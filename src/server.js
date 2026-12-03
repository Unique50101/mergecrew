'use strict';
const http=require('node:http');
const path=require('node:path');
const {Board}=require('./store');
const {makePage}=require('./page');
function createRunner({file=path.resolve('.mergecrew/board.json'),max=5,stepMs=1200,token=''}={}) {
  if(!Number.isInteger(max)||max<1||max>100)throw Error('MERGECREW_MAX_ACTIVE must be 1–100.');
  if(!Number.isInteger(stepMs)||stepMs<1)throw Error('stepMs must be positive.');
  const board=new Board(file,{max,stepMs});
  const toJSON=(res,code,payload)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(payload));};
  const server=http.createServer(async(req,res)=>{
    try {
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
      if(req.method==='GET'&&url.pathname==='/board')return toJSON(res,200,board.snapshot());
      if(req.method!=='POST')return toJSON(res,404,{error:'Route not found.'});
      if(req.headers['content-type']!=='application/json')return toJSON(res,415,{error:'JSON requests only.'});
      let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>18000)return toJSON(res,413,{error:'Request too large.'});}
      const body=JSON.parse(raw); if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Expected a JSON object.');
      if(url.pathname==='/agents')return toJSON(res,201,board.add(body));
      if(url.pathname==='/demo'){board.seed(body.count);return toJSON(res,201,board.snapshot());}
      const m=url.pathname.match(/^\/agents\/([a-f0-9-]{36})\/(comment|cancel)$/);
      if(!m)return toJSON(res,404,{error:'Route not found.'});
      if(m[2]==='comment')board.comment(m[1],body.text); else board.cancel(m[1]);
      return toJSON(res,200,board.get(m[1]));
    }catch(e){if(!res.headersSent)toJSON(res,400,{error:e instanceof SyntaxError?'Invalid JSON.':e.message});}
  });
  let timer;
  server.requestTimeout=10000;
  server.headersTimeout=5000;
  server.on('listening',()=>{timer=setInterval(()=>board.tick(),Math.min(500,stepMs));timer.unref();});
  server.on('close',()=>clearInterval(timer));
  return {server,board};
}
if(require.main===module){
  const max=Number(process.env.MERGECREW_MAX_ACTIVE||5);
  const port=Number(process.env.PORT||8787);
  const token=process.env.MERGECREW_TOKEN||'';
  const host=process.env.MERGECREW_HOST||'127.0.0.1';
  if(!['127.0.0.1','::1','localhost'].includes(host)&&!token)throw Error('MERGECREW_TOKEN required on non-loopback hosts; serve through HTTPS.');
  const file=path.resolve(process.env.MERGECREW_STATE||'.mergecrew/board.json');
  createRunner({file,max,token}).server.listen(port,host,()=>console.log('MergeCrew simulation listening on '+host+':'+port));
}
module.exports={createRunner};
