'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const ended=new Set(['done','failed','cancelled','interrupted']);
const BOARD_CAPACITY=500;
const BATCH_CAPACITY=200;
const palette=['#75beff','#4fd1a1','#c4a3ff','#ffbe75','#fa869e','#66dce6','#e2db75','#aab7f6'];
const safeText=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max;
function settleUnsentComments(agent){
  let changed=false;
  for(const comment of agent.comments){
    if(comment.state!=='queued')continue;
    comment.state='not sent; add follow-up';changed=true;
  }
  return changed;
}
class Board {
  constructor(file,{max=3,taskTimeout=600000,provider,providerLabel='Codex CLI',requiresTarget=false,project=''}={}) {
    if(typeof provider!=='function')throw Error('A live coding agent provider is required.');
    if(!Number.isInteger(max)||max<1||max>100)throw Error('Active workers must be 1–100.');
    this.file=file;this.max=max;this.taskTimeout=taskTimeout;this.provider=provider;this.providerLabel=providerLabel;this.requiresTarget=requiresTarget;this.project=project;
    this.controllers=new Map();this.closed=false;
    this.data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{version:2,project,agents:[],revision:0};
    if(this.data.version!==2)throw Error('This is an old simulation board. Use a new state file for live tasks.');
    if(this.data.project!==project)throw Error('State belongs to another repository. Use a different state file.');
    let changed=false;
    for(const a of this.data.agents){
      if(a.phase!=='queued'&&!ended.has(a.phase)){
        a.phase='interrupted';this.event(a,'Runner restarted during work; inspect old checkout and submit a new task.');changed=true;
      }
      if(ended.has(a.phase)&&settleUnsentComments(a))changed=true;
    }
    if(!this.data.usageSalt){this.data.usageSalt=randomUUID();changed=true;}
    if(changed)this.save();
  }
  save(){
    this.data.revision++;
    fs.mkdirSync(path.dirname(this.file),{recursive:true,mode:0o700});
    const temp=this.file+'.tmp';
    fs.writeFileSync(temp,JSON.stringify(this.data),{mode:0o600});
    fs.renameSync(temp,this.file);
  }
  add(input){return this.addMany([input])[0];}
  addMany(input){
    if(!Array.isArray(input)||!input.length||input.length>BATCH_CAPACITY)throw Error('Provide between 1 and '+BATCH_CAPACITY+' tasks.');
    if(this.data.agents.length+input.length>BOARD_CAPACITY)throw Error('This board supports up to '+BOARD_CAPACITY+' agents total.');
    const rows=input.map((raw,i)=>{
      if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid task at line '+(i+1)+'.');
      const {task,targetFile='',dependencies=[]}=raw;
      if(!safeText(task,4000))throw Error('Line '+(i+1)+': enter a task up to 4,000 characters.');
      if(this.requiresTarget&&!require('./provider').validTarget(targetFile))throw Error('Line '+(i+1)+': enter a safe relative target file.');
      if(!Array.isArray(dependencies)||dependencies.length>50||dependencies.some(id=>!this.data.agents.some(a=>a.id===id)))throw Error('Choose existing dependencies.');
      const ordinal=this.data.agents.length+i+1;
      const a={id:randomUUID(),ordinal,task:task.trim(),targetFile:this.requiresTarget?targetFile:'',dependencies:[...new Set(dependencies)],color:palette[(ordinal-1)%palette.length],phase:'queued',progress:0,comments:[],events:[],createdAt:Date.now()};
      if(this.profileId)a.profileId=this.profileId;
      this.event(a,'Queued');return a;
    });
    this.data.agents.push(...rows);this.save();return rows;
  }
  get(id){const a=this.data.agents.find(x=>x.id===id);if(!a)throw Error('Agent not found.');return a;}
  event(a,label){if(a.events.length<100)a.events.push({label,at:Date.now()});}
  comment(id,text){
    const a=this.get(id);
    if(ended.has(a.phase))throw Error('This task has ended. Start a follow-up agent.');
    if(!safeText(text,2000)||a.comments.length>=50)throw Error('Enter a comment up to 2,000 characters; maximum 50 per task.');
    a.comments.push({id:randomUUID(),text:text.trim(),at:Date.now(),state:'queued'});this.save();
  }
  cancel(id){
    const a=this.get(id);if(ended.has(a.phase)||a.phase==='cancelling')throw Error('Task is already ending or finished.');
    const running=this.controllers.get(id);
    a.phase=running?'cancelling':'cancelled';
    if(!running)settleUnsentComments(a);
    this.event(a,running?'Stopping live worker':'Cancelled before starting');this.save();
    running?.abort(Error('Cancelled by user.'));
  }
  pump(){
    if(this.closed)return;
    for(const a of this.data.agents){
      if(this.controllers.size>=this.max)break;
      if(a.phase!=='queued'||(a.profileId&&a.profileId!==this.profileId)||!a.dependencies.every(id=>this.get(id).phase==='done'))continue;
      const ctl=new AbortController();this.controllers.set(a.id,ctl);
      a.phase='preparing';this.event(a,'Worker allocated');this.save();
      void this.execute(a,ctl);
    }
  }
  async execute(a,ctl){
    const timeout=setTimeout(()=>ctl.abort(Error('The agent reached its configured timeout.')),this.taskTimeout);
    timeout.unref();
    try{
      const result=await this.provider({
        agent:{id:a.id,ordinal:a.ordinal,task:a.task,targetFile:a.targetFile},signal:ctl.signal,
        milestone:(phase,progress,label)=>{
          if(ctl.signal.aborted||progress<a.progress||(progress===a.progress&&a.events.at(-1)?.label===label))return;
          a.phase=phase;a.progress=progress;this.event(a,label);this.save();
        },
        recordUsage:usage=>{
          const id=this.credentialId || 'default';
          this.data.usage ||= {};
          const counts=this.data.usage[id] ||= {turns:0,reported:0,input:0,output:0};
          counts.turns++;
          const input=usage?.input_tokens ?? usage?.prompt_tokens;
          const output=usage?.output_tokens ?? usage?.completion_tokens;
          if(Number.isSafeInteger(input)&&input>=0&&Number.isSafeInteger(output)&&output>=0){
            counts.input+=input;counts.output+=output;counts.reported++;
          }
          this.save();
        },
        comments:()=>a.comments.filter(c=>c.state==='queued').map(c=>({...c})),
        delivered:ids=>{
          for(const c of a.comments)if(ids.includes(c.id))c.state='sent to provider';
          if(ids.length){this.event(a,'Delivered '+ids.length+' comment(s)');this.save();}
        }
      });
      if(ctl.signal.aborted)throw ctl.signal.reason;
      a.phase='done';a.progress=100;a.result=result;
      this.event(a,'Agent finished; changes available for review');
    }catch(e){
      a.phase=a.phase==='cancelling'?'cancelled':this.closed?'interrupted':'failed';
      a.error=String(ctl.signal.aborted?ctl.signal.reason?.message:e.message).slice(0,350);
      this.event(a,a.phase==='cancelled'?'Cancelled':a.phase==='interrupted'?'Runner stopped':'Agent did not complete');
    }finally{
      if(ended.has(a.phase))settleUnsentComments(a);
      clearTimeout(timeout);this.controllers.delete(a.id);this.save();this.pump();
    }
  }
  stop(){this.closed=true;for(const ctl of this.controllers.values())ctl.abort(Error('Runner stopped.'));}
  snapshot(){
    // Dependencies always refer to earlier tasks, so blocked status propagates in one pass.
    const blocked=new Set();
    const agents=this.data.agents.map(a=>{
      const deps=a.dependencies.map(id=>this.get(id).phase);
      if(a.phase==='queued'&&a.dependencies.some((id,i)=>blocked.has(id)||(ended.has(deps[i])&&deps[i]!=='done')))blocked.add(a.id);
      const status=a.phase!=='queued'?'':a.profileId&&a.profileId!==this.profileId?'waiting for original provider':blocked.has(a.id)?'blocked by failed dependency':deps.some(s=>s!=='done')?'waiting for dependencies':'';
      const {result,profileId,...rest}=a;
      return {...rest,status:status||a.phase,result:result?{summary:result.summary,files:result.files,fileCount:result.fileCount,notice:result.notice,base:result.base,hasPatch:!!result.patch,workspace:result.workspace}:undefined};
    });
    const count=test=>agents.filter(test).length;
    return {usage:this.data.usage?.[this.credentialId||'default']||{turns:0,reported:0,input:0,output:0},mode:'live',provider:this.providerLabel,requiresTarget:this.requiresTarget,project:path.basename(this.project),capacity:BOARD_CAPACITY,batchCapacity:BATCH_CAPACITY,revision:this.data.revision,maxActive:this.max,agents,summary:{
      total:agents.length,running:this.controllers.size,queued:count(a=>a.phase==='queued'),completed:count(a=>a.phase==='done'),
      failed:count(a=>a.phase==='failed'||a.phase==='interrupted'),cancelled:count(a=>a.phase==='cancelled')
    }};
  }
}
module.exports={Board};
