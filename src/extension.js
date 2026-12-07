'use strict';
const vscode=require('vscode');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {makePage}=require('./page');
const {projectId,loopback}=require('./connection');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const {realpath}=require('node:fs/promises');
function activate(context){
  async function workspaceInfo(){
    const folders=vscode.workspace.workspaceFolders||[];
    const roots=await Promise.all(folders.map(async folder=>{
      if(!vscode.workspace.isTrusted)return null;
      try{
        const {stdout}=await execFile('git',['rev-parse','--show-toplevel'],{cwd:folder.uri.fsPath,encoding:'utf8',timeout:3000,windowsHide:true});
        return projectId(await realpath(stdout.trim()));
      }catch{return null;}
    }));
    return {names:folders.map(f=>f.name),roots:roots.filter(Boolean),trusted:!!vscode.workspace.isTrusted};
  }
  function bindWebview(webview,view){
    webview.options={enableScripts:true,localResourceRoots:[]};
    webview.html=makePage({view}).html;
    const handle=async ({action,payload={}})=>{
        try{
          if(action==='openWorkspace'){await vscode.commands.executeCommand('mergecrew.open');return;}
          if(action==='openFolder'){await vscode.commands.executeCommand('workbench.action.files.openFolder');return;}
          if(action==='trustProject'){await vscode.commands.executeCommand('workbench.trust.manage');return;}
          if(vscode.workspace.isTrusted===false && action!=='workspace')throw Error('Trust the workspace before connecting a provider or running agents.');
          if(action==='runnerToken'){await vscode.commands.executeCommand('mergecrew.token');return;}
          if(action==='startLocal'){await vscode.commands.executeCommand('mergecrew.startLocal');return;}
          const target=new URL(vscode.workspace.getConfiguration('mergecrew').get('runnerUrl'));
          const local=loopback(target.hostname);
          if(target.username||target.password||(!local&&target.protocol!=='https:')||!['http:','https:'].includes(target.protocol))throw Error('Use a loopback URL or HTTPS for the runner.');
          const secretName='mergecrew.provider.'+projectId(JSON.stringify([target.origin,(vscode.workspace.workspaceFolders||[]).map(f=>f.uri.toString())]));
          if(action==='workspace'||action==='forgetProvider'){
            if(action==='forgetProvider')await context.secrets.delete(secretName);
            const saved=vscode.workspace.isTrusted?await context.secrets.get(secretName):undefined;
            const profile=saved?JSON.parse(saved):null;
            await webview.postMessage({context:{...await workspaceInfo(),local,origin:target.origin,saved:profile?{mode:profile.mode,model:profile.model,endpoint:profile.endpoint}:null},action});
            return;
          }
          const id=typeof payload.id==='string'&&/^[a-f0-9-]{36}$/.test(payload.id)?payload.id:'invalid';
          const routes={setup:['POST','/setup'],snapshot:['GET','/board'],add:['POST','/agents'],batch:['POST','/agents/batch'],result:['GET','/agents/'+id+'/result'],comment:['POST','/agents/'+id+'/comment'],cancel:['POST','/agents/'+id+'/cancel']};
          if(!Object.hasOwn(routes,action))return;
          const token=await context.secrets.get('mergecrew.runnerToken.'+target.origin);
          const [method,route]=routes[action];const request=async (m,p,body=payload)=>{
            const headers=token?{Authorization:'Bearer '+token}:{};
            if(m==='POST')headers['content-type']='application/json';
            const res=await fetch(new URL(p,target),{method:m,headers,body:m==='POST'?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(action==='setup'?25000:4000)});
            const json=await res.json();if(!res.ok)throw Error(json.error||'Runner request failed');
            return json;
          };
          if(action==='setup'){
            const info=await workspaceInfo();
            if(!info.trusted||!info.names.length)throw Error('Open and trust the project folder in VS Code first.');
            const observed=await request('GET','/board');
            if(!observed.setup)throw Error('Update the runner to MergeCrew 0.5.0, then restart it.');
            if(local&&!info.roots.includes(observed.setup.projectId))throw Error('The runner belongs to a different project. Stop it and start one from this workspace.');
            let form=payload;
            if(payload.mode==='saved'){
              const saved=await context.secrets.get(secretName);
              if(!saved)throw Error('No saved key for this workspace. Paste a key to connect.');
              form=JSON.parse(saved);
            }
            if(form.mode!=='existing'&&!local)throw Error('Set the provider on the remote runner host.');
            const board=await request(method,route,{mode:form.mode,model:form.model,endpoint:form.endpoint,apiKey:form.apiKey});
            if(payload.remember && form.apiKey && form.mode!=='existing'){
              await context.secrets.store(secretName,JSON.stringify({mode:form.mode,model:form.model,endpoint:form.endpoint,apiKey:form.apiKey}));
            }
            await webview.postMessage({board,action});return;
          }
          const result=await request(method,route);
          if(action==='result'){await webview.postMessage({result,id,action});return;}
          const board=action==='snapshot'?result:await request('GET','/board');
          await webview.postMessage({board,action});
        }catch(e){
          await webview.postMessage({action,error:e.message==='fetch failed'?'Runner not reachable. Use Start Local Runner or configure a remote HTTPS runner.':e.message});
        }
      };
    const refresh=()=>handle({action:'workspace'});
    const listeners=[
      webview.onDidReceiveMessage(handle),
      vscode.workspace.onDidGrantWorkspaceTrust?.(refresh),
      vscode.workspace.onDidChangeWorkspaceFolders?.(refresh),
      vscode.workspace.onDidChangeConfiguration?.(event=>{if(event.affectsConfiguration('mergecrew.runnerUrl'))refresh();})
    ];
    return {dispose(){for(const listener of listeners)listener?.dispose();}};
  }
  let workspacePanel;
  const provider={resolveWebviewView(view){
    const bridge=bindWebview(view.webview,'sidebar');
    view.onDidDispose?.(()=>bridge?.dispose());
  }};
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('mergecrew.board',provider));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.open',()=>{
    if(workspacePanel){workspacePanel.reveal(vscode.ViewColumn.Active);return;}
    const panel=vscode.window.createWebviewPanel('mergecrew.workspace','MergeCrew Workspace',vscode.ViewColumn.Active,{enableScripts:true,retainContextWhenHidden:true});
    workspacePanel=panel;
    const bridge=bindWebview(panel.webview,'workspace');
    panel.onDidDispose(()=>{if(workspacePanel===panel)workspacePanel=undefined;bridge?.dispose();});
  }));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.sidebar',()=>vscode.commands.executeCommand('mergecrew.board.focus')));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.token',async ()=>{
    const origin=new URL(vscode.workspace.getConfiguration('mergecrew').get('runnerUrl')).origin;
    const token=await vscode.window.showInputBox({password:true,ignoreFocusOut:true,prompt:'Runner token for '+origin+' (leave empty to clear)'});
    if(token===undefined)return;
    if(token)await context.secrets.store('mergecrew.runnerToken.'+origin,token);
    else await context.secrets.delete('mergecrew.runnerToken.'+origin);
  }));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.startLocal',async ()=>{
    if(!vscode.workspace.isTrusted){await vscode.window.showErrorMessage('Trust the Git workspace before starting live coding agents.');return;}
    const address=new URL(vscode.workspace.getConfiguration('mergecrew').get('runnerUrl'));
    if(!loopback(address.hostname)||address.protocol!=='http:'){await vscode.window.showErrorMessage('Choose a local HTTP Runner URL in MergeCrew settings to start a local runner.');return;}
    const folders=vscode.workspace.workspaceFolders||[];
    const folder=folders.length===1?folders[0]:folders.length>1?await vscode.window.showWorkspaceFolderPick():null;
    if(!folder||folder.uri.scheme!=='file'&&folder.uri.scheme!=='vscode-remote'){await vscode.window.showErrorMessage('Open the authorized Git project first.');return;}
    const choice=await vscode.window.showWarningMessage('Start the MergeCrew runner on committed files in '+folder.name+'? Tasks you submit may use your provider quota. Edits stay in separate checkouts.',{modal:true},'Start');
    if(choice!=='Start')return;
    const key=createHash('sha256').update(folder.uri.fsPath).digest('hex').slice(0,16);
    const state=path.join(context.globalStorageUri.fsPath,key,'live-v2.json');
    const env={MERGECREW_REPO:folder.uri.fsPath,MERGECREW_STATE:state,MERGECREW_HOST:address.hostname==='[::1]'?'::1':'127.0.0.1',MERGECREW_MAX_ACTIVE:'3',PORT:address.port||'80'};
    const exec=new vscode.ProcessExecution('node',[path.join(context.extensionPath,'src','server.js')],{cwd:folder.uri.fsPath,env});
    const task=new vscode.Task({type:'mergecrew'},folder,'Live Runner','MergeCrew',exec,[]);
    task.presentationOptions={reveal:vscode.TaskRevealKind.Always};
    await vscode.tasks.executeTask(task);
  }));
}
module.exports={activate,deactivate(){}};
