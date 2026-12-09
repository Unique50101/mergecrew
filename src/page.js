'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');
const {formatStarterAssignment}=require('./starter-assignment');
const setupScript=fs.readFileSync(path.join(__dirname,'setup-ui.js'),'utf8');
const template=fs.readFileSync(path.join(__dirname,'board.html'),'utf8');
function makePage({browser=false,view=browser?'browser':'sidebar'}={}){
  const nonce=randomBytes(24).toString('base64');
  const csp="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; style-src-attr 'unsafe-inline'; connect-src "+(browser?"'self'":"'none'")+"; frame-ancestors 'none'; base-uri 'none'";
  return {html:template.replace('{{VIEW}}',view).replace('{{SETUP_SCRIPT}}',()=>setupScript).replace('{{PLAN_HELPER}}',()=>formatStarterAssignment.toString()).replace('{{CSP}}',csp).replaceAll('{{NONCE}}',nonce),csp};
}
module.exports={makePage};
