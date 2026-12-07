'use strict';
const http=require('node:http');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {Board}=require('./store');
const {makePage}=require('./page');
const {createConnection,loopback}=require('./connection');
function createRunner({file,max=3,token='',provider,providerLabel,requiresTarget,project='',taskTimeout=600000,connection}){
  const board=new Board(file,{max,provider,providerLabel,requiresTarget,project,taskTimeout});
  if(connection)connection.attach(board);
  function localControl(req){
    const bound=server.address();
    return typeof bound==='object' && loopback(bound?.address) && loopback(new URL('http://'+req.headers.host).hostname);
  }
  const snapshot=req=>({...board.snapshot(),...(connection?{setup:{...connection.status(board),canConfigure:localControl(req)}}:{})});
  const toJSON=(res,code,payload)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(payload));};
  const server=http.createServer(async(req,res)=>{
    try{
      const host=req.headers.host||'';
      if(!token&&!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host))return toJSON(res,403,{error:'Use the loopback runner address.'});
      if(req.headers.origin){
        let origin;
        try{origin=new URL(req.headers.origin);}catch{return toJSON(res,403,{error:'Invalid origin.'});}
        if(origin.host!==host||!['http:','https:'].includes(origin.protocol))return toJSON(res,403,{error:'Cross-origin requests are not allowed.'});
      }
      const url=new URL(req.url,'http://localhost');
      if(req.method==='GET'&&url.pathname==='/'){
        const {html,csp}=makePage({browser:true});
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
        return res.end(html);
      }
      if(token&&req.headers.authorization!=='Bearer '+token)return toJSON(res,401,{error:'Runner token required.'});
      if(req.method==='GET'&&url.pathname==='/board')return toJSON(res,200,snapshot(req));
      const m=url.pathname.match(/^\/agents\/([a-f0-9-]{36})\/(comment|cancel|result)$/);
      if(req.method==='GET'&&m?.[2]==='result'){
        const result=board.get(m[1]).result;
        return result?toJSON(res,200,result):toJSON(res,404,{error:'No completed result yet.'});
      }
      if(req.method!=='POST')return toJSON(res,404,{error:'Route not found.'});
      if(req.headers['content-type']!=='application/json')return toJSON(res,415,{error:'JSON requests only.'});
      req.setEncoding('utf8');let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1000000)return toJSON(res,413,{error:'Request too large.'});}
      const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Expected a JSON object.');
      if(url.pathname==='/setup'&&connection){
        await connection.check(board,body,localControl(req));
        return toJSON(res,200,snapshot(req));
      }
      if(url.pathname==='/agents/batch'){
        const agents=board.addMany(body.tasks);board.pump();return toJSON(res,201,{agents});
      }
      if(url.pathname==='/agents'){
        const a=board.add(body);board.pump();return toJSON(res,201,a);
      }
      if(!m||m[2]==='result')return toJSON(res,404,{error:'Route not found.'});
      if(m[2]==='comment')board.comment(m[1],body.text);else board.cancel(m[1]);
      return toJSON(res,200,board.get(m[1]));
    }catch(e){if(!res.headersSent)toJSON(res,400,{error:e instanceof SyntaxError?'Invalid JSON.':e.message});}
  });
  server.requestTimeout=10000;server.headersTimeout=5000;
  server.once('listening',()=>board.pump());server.once('close',()=>board.stop());
  return {server,board};
}
if(require.main===module){
  try{
    const root=process.env.MERGECREW_REPO||process.cwd();
    const repository=fs.realpathSync(root);
    try {execFileSync('git',['rev-parse','--verify','HEAD'],{cwd:repository,stdio:'ignore',timeout:10000,windowsHide:true});}
    catch {throw Error('Open a Git project with at least one commit, then run mergecrew from its folder.');}
    const projectRoot=fs.realpathSync(execFileSync('git',['rev-parse','--show-toplevel'],{cwd:repository,encoding:'utf8',timeout:10000,windowsHide:true}).trim());
    const max=Number(process.env.MERGECREW_MAX_ACTIVE||3);
    const port=Number(process.env.PORT||8787);
    const taskTimeout=Number(process.env.MERGECREW_TIMEOUT_MS||600000);
    if(!Number.isInteger(taskTimeout)||taskTimeout<1000||taskTimeout>3600000)throw Error('MERGECREW_TIMEOUT_MS must be 1000–3600000.');
    const host=process.env.MERGECREW_HOST||'127.0.0.1';
    const token=process.env.MERGECREW_TOKEN||'';
    if(!['127.0.0.1','::1','localhost'].includes(host)&&token.length<24)throw Error('For remote hosts, configure a strong MERGECREW_TOKEN and HTTPS.');
    const file=path.resolve(process.env.MERGECREW_STATE||'.mergecrew/live-v2.json');
    const workspaceRoot=path.resolve(process.env.MERGECREW_WORKSPACES||path.join(path.dirname(file),'workspaces'));
    const endpoint=process.env.MERGECREW_MODEL_ENDPOINT;
    const key=process.env.CODEX_API_KEY || process.env.OPENAI_API_KEY || '';
    const initial=endpoint?{mode:'chat',endpoint,model:process.env.MERGECREW_MODEL,key:process.env.MERGECREW_MODEL_KEY||''}:
      {mode:key?'codex-key':'codex',model:process.env.MERGECREW_CODEX_MODEL||'',key};
    const connection=createConnection({repository:projectRoot,workspaceRoot,command:process.env.MERGECREW_CODEX||'codex',initial});
    const runner=createRunner({file,max,token,project:projectRoot,taskTimeout,connection,provider:()=>{throw Error('Provider has not started.');}});
    const shutdown=()=>{runner.board.stop();runner.server.close();};
    process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
    runner.server.listen(port,host,()=>console.log('MergeCrew live runner listening on '+host+':'+port));
  }catch(e){console.error('MergeCrew: '+e.message);process.exitCode=1;}
}
module.exports={createRunner};
