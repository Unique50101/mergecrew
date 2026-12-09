'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Board}=require('../src/store');
const {createRunner}=require('../src/server');
const {validTarget}=require('../src/provider');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const temp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'mergecrew-test-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return path.join(d,'state.json');};
const result=summary=>({summary,files:['sample.js'],fileCount:1,patch:'+ return 42;',base:'abcdef12'});
async function until(f,ms=2000){const end=Date.now()+ms;for(;;){if(f())return;if(Date.now()>end)throw Error('Timed out waiting for test state');await delay(5);}}
test('125 tasks are numbered and respect the configured 12-worker cap',async t=>{
  let running=0,peak=0;
  const board=new Board(temp(t),{max:12,provider:async({agent,milestone})=>{
    running++;peak=Math.max(peak,running);milestone('workspace',20,'Checkout ready');await delay(8);running--;return result('Task '+agent.ordinal);
  }});
  assert.throws(()=>board.addMany([{task:'valid'},null]),/line 2/);
  assert.equal(board.snapshot().summary.total,0);
  board.addMany(Array.from({length:125},(_,i)=>({task:'Task '+i})));
  assert.throws(()=>board.addMany(Array.from({length:201},()=>({task:'Too many'}))),/200/);
  board.pump();
  await until(()=>board.snapshot().summary.completed===125,5000);
  assert.equal(peak,12);
  assert.deepEqual(board.snapshot().agents.map(a=>a.ordinal),Array.from({length:125},(_,i)=>i+1));
  assert.ok(board.snapshot().agents.every(a=>a.progress===100&&a.result.hasPatch));
});
test('dependencies only run after success; comments are acknowledged by provider',async t=>{
  const file=temp(t);
  const board=new Board(file,{max:2,provider:async({agent,comments,delivered,milestone})=>{
    milestone('working',40,'Active');
    await delay(18);
    delivered(comments().map(c=>c.id));
    if(agent.task==='fail')throw Error('Test worker failed');
    return result('Finished '+agent.task);
  }});
  const a=board.add({task:'first'});const b=board.add({task:'second',dependencies:[a.id]});
  const c=board.add({task:'fail'});const d=board.add({task:'must stay blocked',dependencies:[c.id]});
  board.pump();board.comment(a.id,'Add this requirement.');
  assert.equal(board.get(b.id).phase,'queued');
  await until(()=>board.get(b.id).phase==='done');
  const snapshot=board.snapshot();
  assert.equal(snapshot.agents.find(x=>x.id===d.id).status,'blocked by failed dependency');
  assert.equal(board.get(a.id).comments[0].state,'sent to provider');
  assert.equal(new Board(file,{provider:async()=>{}}).get(a.id).result.summary,'Finished first');
});
test('runner reports tasks blocked by a failed dependency through multiple levels',async t=>{
  let finish;
  const hold=new Promise(resolve=>{finish=resolve;});
  const calls=[];
  const {server,board}=createRunner({file:temp(t),provider:async({agent})=>{
    calls.push(agent.task);
    if(agent.task==='Fail prerequisite'){
      await hold;
      throw Error('Test worker failed');
    }
    return result('Finished '+agent.task);
  }});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const url='http://127.0.0.1:'+server.address().port;
  const add=async(task,dependencies=[])=>{
    const response=await fetch(url+'/agents',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({task,dependencies})});
    assert.equal(response.status,201);
    return response.json();
  };
  const statuses=async()=>{
    const response=await fetch(url+'/board');
    assert.equal(response.status,200);
    return new Map((await response.json()).agents.map(a=>[a.id,a.status]));
  };
  let root,middle,leaf,cross,healthy;
  try {
    root=await add('Fail prerequisite');
    middle=await add('Direct dependency',[root.id]);
    leaf=await add('Indirect dependency',[middle.id]);
    healthy=await add('Independent success');
    cross=await add('Mixed dependencies',[healthy.id,leaf.id]);
    const before=await statuses();
    for(const agent of [middle,leaf,cross])assert.equal(before.get(agent.id),'waiting for dependencies');
  }finally{finish();}
  await until(()=>board.get(root.id).phase==='failed'&&board.get(healthy.id).phase==='done');
  const after=await statuses();
  assert.equal(after.get(root.id),'failed');
  assert.equal(after.get(healthy.id),'done');
  assert.equal(after.get(middle.id),'blocked by failed dependency');
  assert.equal(after.get(leaf.id),'blocked by failed dependency');
  assert.equal(after.get(cross.id),'blocked by failed dependency');
  assert.deepEqual(calls,['Fail prerequisite','Independent success']);
});
test('cancellation waits for worker termination and never reports completion',async t=>{
  const board=new Board(temp(t),{max:1,provider:({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>setTimeout(()=>reject(signal.reason),25),{once:true}))});
  const a=board.add({task:'run'}),b=board.add({task:'next'});
  board.pump();board.comment(a.id,'Undelivered feedback');board.cancel(a.id);
  assert.equal(board.get(a.id).phase,'cancelling');assert.equal(board.get(b.id).phase,'queued');
  await until(()=>board.get(a.id).phase==='cancelled');
  assert.equal(board.snapshot().agents[0].comments[0].state,'not sent; add follow-up');
  assert.notEqual(board.get(a.id).progress,100);
  assert.notEqual(board.get(b.id).phase,'queued');
  board.stop();await until(()=>board.controllers.size===0);
});
test('cancelling a queued task closes out and persists its unsent comments',t=>{
  const file=temp(t);
  const board=new Board(file,{provider:async()=>result('Unused')});
  const agent=board.add({task:'Cancel this before a worker starts'});
  board.comment(agent.id,'Feedback before start');
  board.cancel(agent.id);
  assert.equal(board.snapshot().agents[0].phase,'cancelled');
  assert.equal(board.snapshot().agents[0].comments[0].state,'not sent; add follow-up');
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).agents[0].comments[0].state,'not sent; add follow-up');
});
test('failed tasks preserve delivered comments and close out only unsent comments',async t=>{
  const board=new Board(temp(t),{provider:async({comments,delivered})=>{
    delivered([comments()[0].id]);
    throw Error('Test worker failed');
  }});
  const agent=board.add({task:'Fail after reading one comment'});
  board.comment(agent.id,'First comment');
  board.comment(agent.id,'Second comment');
  board.pump();
  await until(()=>board.get(agent.id).phase==='failed');
  assert.deepEqual(board.snapshot().agents[0].comments.map(c=>c.state),[
    'sent to provider','not sent; add follow-up'
  ]);
});
test('restart reconciles unsent comments on ended tasks but keeps genuinely queued comments',t=>{
  const file=temp(t);
  const opts={provider:async()=>result('Unused')};
  const board=new Board(file,opts);
  for(const task of ['Was active','Previously ended','Still waiting']){
    const agent=board.add({task});
    board.comment(agent.id,'Undelivered feedback');
  }
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));
  saved.agents[0].phase='working';
  saved.agents[1].phase='cancelled';
  fs.writeFileSync(file,JSON.stringify(saved));
  const restarted=new Board(file,opts);
  assert.deepEqual(restarted.snapshot().agents.map(a=>[a.phase,a.comments[0].state]),[
    ['interrupted','not sent; add follow-up'],
    ['cancelled','not sent; add follow-up'],
    ['queued','queued']
  ]);
});
test('runner API rejects unauthorized, cross-origin, invalid paths and serves result',async t=>{
  const {server,board}=createRunner({file:temp(t),token:'test-secret',requiresTarget:true,provider:async()=>result('Worked')});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const url='http://127.0.0.1:'+server.address().port;
  const post=(route,body,origin=url)=>fetch(url+route,{method:'POST',headers:{authorization:'Bearer test-secret','content-type':'application/json',origin},body:JSON.stringify(body)});
  const dashboard=await fetch(url);
  assert.ok(dashboard.headers.get('content-security-policy').includes("default-src 'none'"));
  assert.match(await dashboard.text(),/Live coding agents/);
  assert.equal((await fetch(url+'/board')).status,401);
  assert.equal((await post('/agents',{task:'t'},'https://other.invalid')).status,403);
  assert.equal((await post('/agents',{task:'t',targetFile:'../outside.js'})).status,400);
  for(const file of ['.git/config','src/.env','/tmp/x','a\\b.js','a/file.pem','a/../x'])assert.equal(validTarget(file),false);
  assert.equal(validTarget('src/math.js'),true);
  const create=await post('/agents',{task:'Write tests',targetFile:'src/tests.js'});
  assert.equal(create.status,201);
  const a=await create.json();
  await until(()=>board.get(a.id).phase==='done');
  const detail=await fetch(url+'/agents/'+a.id+'/result',{headers:{authorization:'Bearer test-secret'}});
  assert.equal((await detail.json()).patch,'+ return 42;');
});
