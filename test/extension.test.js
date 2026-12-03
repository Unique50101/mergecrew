'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createRunner}=require('../src/server');
test('VS Code bridge registers and sends a task to the runner',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mergecrew-bridge-'));
  const {server}=createRunner({file:path.join(dir,'board.json'),provider:async()=>({summary:'Integration summary',files:[],fileCount:0,patch:''})});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});});
  const endpoint='http://127.0.0.1:'+server.address().port;
  let provider,created=0,revealed=0,disposed;const commands={};
  const vscode={window:{registerWebviewViewProvider(id,p){assert.equal(id,'mergecrew.board');provider=p;return {};},createWebviewPanel(view,title,column){
    created++;assert.equal(view,'mergecrew.workspace');assert.equal(title,'MergeCrew Workspace');assert.equal(column,-1);
    return {webview:{onDidReceiveMessage:()=>({dispose(){}})},reveal(){revealed++;},onDidDispose(fn){disposed=fn;}};
  }},ViewColumn:{Active:-1},
    workspace:{getConfiguration:()=>({get:()=>endpoint})},commands:{registerCommand:(name,callback)=>{commands[name]=callback;return {};}}};
  const loader=Module._load;let extension;
  try{Module._load=function(request,...rest){return request==='vscode'?vscode:loader.call(this,request,...rest);};extension=require('../src/extension');}
  finally{Module._load=loader;}
  extension.activate({subscriptions:[],secrets:{get:async()=>undefined}});
  const output=[];let callback;const webview={onDidReceiveMessage:fn=>{callback=fn;},postMessage:async msg=>output.push(msg)};
  provider.resolveWebviewView({webview});
  assert.match(webview.html,/New agent task/);assert.ok(webview.options.enableScripts);
  await callback({action:'add',payload:{task:'Exercise the real HTTP endpoint.'}});
  assert.equal(output.at(-1).board.agents[0].task,'Exercise the real HTTP endpoint.');
  commands['mergecrew.open']();commands['mergecrew.open']();
  assert.equal(created,1);assert.equal(revealed,1);
  disposed();commands['mergecrew.open']();assert.equal(created,2);
});
