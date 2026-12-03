'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Board}=require('../src/store');
const {createRunner}=require('../src/server');
const dir=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'mergecrew-test-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return path.join(d,'state.json');};
test('100 simulated agents respect the worker cap and all reach 100%',t=>{
  const board=new Board(dir(t),{max:12,stepMs:10});
  const now=Date.now();board.seed(100);
  let peak=0;
  for(let i=0;i<40;i++){board.tick(now+i*10);peak=Math.max(peak,board.snapshot().summary.running);}
  const s=board.snapshot();
  assert.equal(peak,12);
  assert.equal(s.summary.total,100);
  assert.equal(s.summary.completed,100);
  assert.ok(s.agents.every(a=>a.progress===100&&a.result.startsWith('Simulation complete')));
});
test('add mid-run, dependencies, comments, cancelled dependencies, persistence',t=>{
  const file=dir(t); const now=Date.now();
  const a=new Board(file,{max:2,stepMs:10});
  const first=a.add({name:'API',task:'Plan input validation'});a.tick(now);
  const next=a.add({name:'UI',task:'Add button',dependencies:[first.id]});
  a.comment(first.id,'Use the existing API.');
  const other=a.add({name:'Docs',task:'Write quickstart'});
  const blocked=a.add({name:'Tests',task:'Verify docs',dependencies:[other.id]});
  a.cancel(other.id);
  assert.equal(a.snapshot().agents.find(x=>x.id===blocked.id).status,'blocked by stopped dependency');
  const b=new Board(file,{max:2,stepMs:10});
  assert.equal(b.get(first.id).comments[0].state,'queued');
  assert.equal(b.snapshot().agents.find(x=>x.id===next.id).status,'waiting for dependencies');
  for(let i=1;i<=2;i++){b.tick(now+i*10);assert.equal(b.get(next.id).phase,'queued');}
  for(let i=3;i<=10;i++)b.tick(now+i*10);
  assert.equal(b.get(next.id).phase,'done');
  assert.equal(b.get(first.id).comments[0].state,'acknowledged in simulation');
  assert.throws(()=>b.comment(first.id,'late'),/ended/);
});
test('runner HTTP dashboard, auth, same-origin mutation, validation',async t=>{
  const {server}=createRunner({file:dir(t),token:'test-secret'});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  const address='http://127.0.0.1:'+server.address().port;
  const post=(route,body,origin=address)=>fetch(address+route,{method:'POST',headers:{authorization:'Bearer test-secret','content-type':'application/json',origin},body:JSON.stringify(body)});
  const dashboard=await fetch(address);
  assert.ok(dashboard.headers.get('content-security-policy').includes("default-src 'none'"));
  assert.match(await dashboard.text(),/Simulation • no AI calls/);
  assert.equal((await fetch(address+'/board')).status,401);
  assert.equal((await post('/demo',{count:5},'https://other.invalid')).status,403);
  assert.equal((await post('/demo',{count:101})).status,400);
  const create=await post('/agents',{name:'Test',task:'One real input'});
  assert.equal(create.status,201);
  const agent=await create.json();
  assert.equal((await post('/agents/'+agent.id+'/comment',{text:'Try a long title.'})).status,200);
  const snapshot=await fetch(address+'/board',{headers:{authorization:'Bearer test-secret'}});
  assert.equal((await snapshot.json()).agents[0].comments.length,1);
});
