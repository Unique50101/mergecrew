'use strict';
const fs=require('node:fs');
const path=require('node:path');

// Node cannot execute npm's Windows .cmd shim directly. Run its JS entry
// with Node instead, without opening a shell or adding credentials to argv.
function codexInvocation(command,args){
  if(process.platform==='win32' && (command==='codex'||/codex\.cmd$/i.test(command))){
    const dirs=path.isAbsolute(command)?[path.dirname(command)]:(process.env.Path||process.env.PATH||'').split(path.delimiter);
    for(const dir of dirs.filter(Boolean)){
      const native=path.join(dir,'codex.exe');
      if(fs.existsSync(native))return [native,args];
      const entry=path.join(dir,'node_modules','@openai','codex','bin','codex.js');
      if(fs.existsSync(entry))return [process.execPath,[entry,...args]];
    }
  }
  return [command,args];
}
module.exports={codexInvocation};
