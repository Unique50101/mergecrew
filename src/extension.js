'use strict';
const vscode=require('vscode');
const {makePage}=require('./page');
function activate(context){
  const provider={
    resolveWebviewView(view){
      view.webview.options={enableScripts:true,localResourceRoots:[]};
      view.webview.html=makePage().html;
      view.webview.onDidReceiveMessage(async ({action,payload={}})=>{
        try{
          const target=new URL(vscode.workspace.getConfiguration('mergecrew').get('runnerUrl'));
          const local=['localhost','127.0.0.1','[::1]'].includes(target.hostname);
          if(target.username||target.password||(!local&&target.protocol!=='https:')||!['http:','https:'].includes(target.protocol))throw Error('Use a loopback URL or HTTPS for the runner.');
          const id=typeof payload.id==='string'&&/^[a-f0-9-]{36}$/.test(payload.id)?payload.id:'invalid';
          const routes={snapshot:['GET','/board'],add:['POST','/agents'],demo:['POST','/demo'],comment:['POST','/agents/'+id+'/comment'],cancel:['POST','/agents/'+id+'/cancel']};
          if(!Object.hasOwn(routes,action))return;
          const token=await context.secrets.get('mergecrew.runnerToken.'+target.origin);
          const [method,route]=routes[action];const request=async (m,p)=>{
            const headers=token?{Authorization:'Bearer '+token}:{};
            if(m==='POST')headers['content-type']='application/json';
            const res=await fetch(new URL(p,target),{method:m,headers,body:m==='POST'?JSON.stringify(payload):undefined,redirect:'error',signal:AbortSignal.timeout(4000)});
            const json=await res.json();if(!res.ok)throw Error(json.error||'Runner request failed');
            return json;
          };
          const result=await request(method,route);
          const board=action==='snapshot'||action==='demo'?result:await request('GET','/board');
          await view.webview.postMessage({board});
        }catch(e){
          await view.webview.postMessage({error:e.message==='fetch failed'?'Runner not reachable. Start npm start in the source folder, or set MergeCrew: Runner Url.':e.message});
        }
      });
    }
  };
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('mergecrew.board',provider));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.open',()=>vscode.commands.executeCommand('mergecrew.board.focus')));
  context.subscriptions.push(vscode.commands.registerCommand('mergecrew.token',async ()=>{
    const origin=new URL(vscode.workspace.getConfiguration('mergecrew').get('runnerUrl')).origin;
    const token=await vscode.window.showInputBox({password:true,ignoreFocusOut:true,prompt:'Runner token for '+origin+' (leave empty to clear)'});
    if(token===undefined)return;
    if(token)await context.secrets.store('mergecrew.runnerToken.'+origin,token);
    else await context.secrets.delete('mergecrew.runnerToken.'+origin);
  }));
}
module.exports={activate,deactivate(){}};
