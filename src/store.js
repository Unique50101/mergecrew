'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const phase = ['queued', 'preparing', 'working', 'checking', 'done'];
const terminal = new Set(['done', 'failed', 'cancelled']);
const palette = ['#75beff','#4fd1a1','#c4a3ff','#ffbe75','#fa869e','#66dce6','#e2db75','#aab7f6'];
class Board {
  constructor(file, { max = 5, stepMs = 1200 } = {}) {
    this.file=file; this.max=max; this.stepMs=stepMs;
    this.data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{agents:[], revision:0};
  }
  save() {
    this.data.revision++;
    fs.mkdirSync(path.dirname(this.file), {recursive:true,mode:0o700});
    const temp=this.file+'.tmp';
    fs.writeFileSync(temp,JSON.stringify(this.data),{mode:0o600});
    fs.renameSync(temp,this.file);
  }
  add({name,task,dependencies=[]},save=true) {
    if(this.data.agents.length>=500) throw Error('This preview supports 500 task cards per board.');
    const text=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max;
    if(!text(name,80)||!text(task,4000)) throw Error('Enter a name (up to 80 characters) and task (up to 4,000).');
    if(!Array.isArray(dependencies)||dependencies.length>50||dependencies.some(id=>!this.data.agents.some(a=>a.id===id))) throw Error('Select existing task dependencies only.');
    const ordinal=this.data.agents.length+1;
    const a={id:randomUUID(),ordinal,name:name.trim(),task:task.trim(),dependencies:[...new Set(dependencies)],color:palette[(ordinal-1)%palette.length],phase:'queued',progress:0,comments:[],events:[],createdAt:Date.now()};
    this.event(a,'Task queued'); this.data.agents.push(a); if(save)this.save();return a;
  }
  seed(count) {
    if(!Number.isInteger(count)||count<1||count>100||this.data.agents.length+count>500) throw Error('Choose 1–100 demo tasks, within the board capacity.');
    const roles=['UI','API','Docs','Test','Integration','Accessibility','Data','Build'];
    for(let i=0;i<count;i++)this.add({name:roles[i%roles.length]+' '+(this.data.agents.length+1),task:'Sample dashboard task. Simulation only; no repository changes.'},false);
    this.save();
  }
  get(id){const a=this.data.agents.find(x=>x.id===id);if(!a)throw Error('Agent not found.');return a;}
  event(a,label) { a.events.push({label,at:Date.now()}); }
  comment(id,text) {
    const a=this.get(id); if(terminal.has(a.phase))throw Error('This task has ended. Add a follow-up task instead.');
    if(typeof text!=='string'||!text.trim()||text.length>2000||a.comments.length>=50)throw Error('Enter a comment up to 2,000 characters; maximum 50 per task.');
    a.comments.push({text:text.trim(),at:Date.now(),state:'queued'}); this.save();
  }
  cancel(id) {const a=this.get(id);if(terminal.has(a.phase))throw Error('This task has already ended.');a.phase='cancelled';this.event(a,'Cancelled');this.save();}
  tick(now=Date.now()) {
    let changed=false;
    for(const a of this.data.agents){
      if(a.phase==='queued'||terminal.has(a.phase)||a.nextAt>now)continue;
      const next=phase.indexOf(a.phase)+1;
      a.phase=phase[next]; a.progress=next*25; a.nextAt=now+this.stepMs;
      for(const c of a.comments)if(c.state==='queued') {c.state='acknowledged in simulation';c.acknowledgedAt=now;}
      this.event(a,['','Workspace prepared (simulated)','Implementation produced (simulated)','Fixture checks completed (simulated)','Simulation complete; no code changed'][next]);
      if(a.phase==='done') a.result='Simulation complete. No model was called, and no files or branches were changed.';
      changed=true;
    }
    let running=this.data.agents.filter(a=>a.phase!=='queued'&&!terminal.has(a.phase)).length;
    for(const a of this.data.agents){
      if(running>=this.max)break;
      if(a.phase!=='queued'||!a.dependencies.every(id=>this.get(id).phase==='done'))continue;
      a.phase='preparing';a.progress=25;a.nextAt=now+this.stepMs;
      this.event(a,'Worker slot assigned (simulated)');running++;changed=true;
    }
    if(changed)this.save();
  }
  snapshot(){
    const agents=this.data.agents.map(a=>{
      const deps=a.dependencies.map(id=>this.get(id).phase);
      const status=a.phase!=='queued'?'':deps.some(s=>s==='cancelled'||s==='failed')?'blocked by stopped dependency':deps.some(s=>s!=='done')?'waiting for dependencies':'';
      return {...a,status:status||a.phase};
    });
    const count=test=>agents.filter(test).length;
    return {mode:'simulation',revision:this.data.revision,maxActive:this.max,agents,summary:{
      total:agents.length,running:count(a=>a.phase!=='queued'&&!terminal.has(a.phase)),queued:count(a=>a.phase==='queued'),
      completed:count(a=>a.phase==='done'),cancelled:count(a=>a.phase==='cancelled')
    }};
  }
}
module.exports={Board};
