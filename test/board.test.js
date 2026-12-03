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
test('cancellation waits for worker termination and never reports completion',async t=>{
  const board=new Board(temp(t),{max:1,provider:({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>setTimeout(()=>reject(signal.reason),25),{once:true}))});
  const a=board.add({task:'run'}),b=board.add({task:'next'});
  board.pump();board.cancel(a.id);
  assert.equal(board.get(a.id).phase,'cancelling');assert.equal(board.get(b.id).phase,'queued');
  await until(()=>board.get(a.id).phase==='cancelled');
  assert.notEqual(board.get(a.id).progress,100);
  assert.notEqual(board.get(b.id).phase,'queued');
  board.stop();await until(()=>board.controllers.size===0);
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
