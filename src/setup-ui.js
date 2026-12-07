// Inlined into the shared webview by page.js under the page's CSP nonce.
let setupContext, checkingProvider=false, checkedConnection='', forceSetup=false, setupError='';
const modeField=$('#provider-mode');
const marker=()=>current?.setup ? current.setup.instance+'/'+current.setup.profileId : '';
const readContinued=()=>api?api.getState()?.continued:sessionStorage.getItem('mergecrew-ui-continued');
const formatCount=value=>Number(value).toLocaleString();

function onRunnerHost(){
  return api ? !!setupContext?.local : ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
}
function projectReady(){
  if(!online || !current?.project)return false;
  if(!api)return true;
  return !!setupContext?.trusted && setupContext.names.length>0 &&
    (!setupContext.local || setupContext.roots.includes(current.setup?.projectId));
}
function providerFields(){
  const mode=modeField.value;
  const chat=mode==='chat', key=chat||mode==='codex-key';
  $('#chat-config').hidden=!chat;$('#key-config').hidden=!key;
  $('#provider-url').required=chat;$('#provider-model').required=chat;
  $('#provider-key').required=mode==='codex-key';
  $('#remember-wrap').hidden=!api||!key;
  const hints={
    existing:current?.setup?.mode==='chat'?'Check the configured model with a small test message. Your provider may charge for this request.':
      current?.setup?.mode==='codex-key'?'Check the configured OpenAI key and the Codex installation.':'Install Codex CLI with npm install -g @openai/codex, then run codex login in the runner terminal.',
    codex:'In the runner terminal, install the CLI with npm install -g @openai/codex and run codex login. Then check your sign-in here.',
    'codex-key':'Install the Codex CLI on the runner with npm install -g @openai/codex. Paste an OpenAI API key below. The check reads the model list.',
    chat:'Enter the full Chat Completions URL and model ID. A local model can use a blank key. The check sends a small test message and may use provider credit.',
    saved:'Use the provider and key saved for this workspace. An API connection check may use provider credit.'
  };
  $('#provider-hint').textContent=(hints[mode]||'')+(key&&!api?' The key stays in runner memory until you switch providers or stop it.':'');
}
function setupFailed(message){
  checkingProvider=false;checkedConnection='';setupError=message||'The connection check failed.';
  refreshSetup();
}
function setupSucceeded(){
  checkingProvider=false;setupError='';checkedConnection=marker();
  $('#provider-key').value='';
  if(api)send('workspace');
}
function refreshSetup(connectionError){
  const local=onRunnerHost(), ready=projectReady(), meta=current?.setup;
  const accepted=!!meta?.verified && ready && readContinued()===marker() && !forceSetup;
  document.body.classList.toggle('setting-up',!accepted);
  $('#first-run').hidden=accepted;
  $('#open-folder').hidden=!api;
  $('#trust-project').hidden=!api||!setupContext?.names.length||setupContext.trusted;
  $('#start-setup').hidden=!api||!local||online||!setupContext?.trusted||!setupContext.names.length;
  $('#access-setup').hidden=local;
  for(const option of modeField.options){
    if(option.value==='existing')continue;
    option.hidden=!local||meta?.canConfigure===false||(option.value==='saved'&&!setupContext?.saved);
  }
  if(modeField.selectedOptions[0]?.hidden)modeField.value='existing';
  $('#forget-provider').hidden=!setupContext?.saved;
  $('#project-guide').textContent=api ?
    'Open and trust a Git project with at least one commit. Start its runner and keep the project open while agents work.' :
    'On the runner computer, open a terminal in your Git project, run mergecrew and keep the terminal open. The project needs at least one commit.';
  const project=$('#project-check');
  project.className='step-status'+(ready?' ok':'');
  if(ready)project.textContent='Connected to '+current.project;
  else if(api && setupContext && !setupContext.names.length)project.textContent='Choose a folder to get started.';
  else if(api && setupContext && !setupContext.trusted)project.textContent='Trust this workspace in VS Code to connect it.';
  else if(online && !meta)project.textContent='Update the runner to MergeCrew 0.5.0 or later, then restart it.';
  else if(online && api && setupContext?.local)project.textContent='The runner is serving another project. Stop its terminal and start the runner in this workspace.';
  else project.textContent=connectionError||(!online?'Waiting for the runner…':'Checking the open project…');
  providerFields();
  $('#check-provider').disabled=!ready||!meta||checkingProvider;
  $('#check-provider').textContent=checkingProvider?'Checking…':'Check connection';
  for(const id of ['provider-mode','provider-url','provider-model','provider-key','remember-key','forget-provider'])$('#'+id).disabled=checkingProvider;
  const valid=ready&&!!meta?.verified&&checkedConnection===marker();
  $('#continue-agents').disabled=!valid||checkingProvider;
  const status=$('#provider-check');
  status.className='step-status'+(setupError?' danger':valid?' ok':'');
  status.textContent=setupError||(valid?meta.label+' is ready.':checkingProvider?'Checking with the provider…':'');
  const usage=current?.usage;
  $('#usage-strip').hidden=!usage;
  if(usage){
    const turns=formatCount(usage.turns)+' completed provider turn'+(usage.turns===1?'':'s');
    const tokens=usage.reported?formatCount(usage.input)+' input · '+formatCount(usage.output)+' output tokens':
      usage.turns?'Token counts unavailable':'No tokens reported yet';
    const partial=usage.reported&&usage.reported<usage.turns?' · counts for '+formatCount(usage.reported)+' turns':'';
    $('#usage-data').textContent=' · This project · '+turns+' · '+tokens+partial;
    $('#usage-strip').title='Agent usage in this project for the active key or CLI sign-in. Setup checks are excluded.';
  }
}
function invalidateConnection(){
  checkedConnection='';setupError='';refreshSetup();
}
modeField.onchange=()=>{
  $('#provider-key').value='';$('#remember-key').checked=false;invalidateConnection();
};
for(const id of ['provider-key','provider-url','provider-model'])$('#'+id).oninput=invalidateConnection;
$('#provider-url').onchange=()=>{$('#provider-key').value='';invalidateConnection();};
$('#provider-form').onsubmit=e=>{
  e.preventDefault();
  if(checkingProvider||!projectReady())return;
  const mode=modeField.value;
  const payload={mode};
  if(mode==='chat'){payload.endpoint=$('#provider-url').value.trim();payload.model=$('#provider-model').value.trim();}
  if(mode==='chat'||mode==='codex-key'){
    payload.apiKey=$('#provider-key').value;
    if(api)payload.remember=$('#remember-key').checked;
  }
  checkedConnection='';setupError='';checkingProvider=true;refreshSetup();send('setup',payload);
};
$('#continue-agents').onclick=()=>{
  if($('#continue-agents').disabled)return;
  saveUi({continued:marker()});forceSetup=false;refreshSetup();$('#compose-text').focus();
};
$('#trust-project').onclick=()=>send('trustProject');
$('#open-folder').onclick=()=>send('openFolder');
$('#start-setup').onclick=()=>send('startLocal');
$('#access-setup').onclick=()=>api?send('runnerToken'):$('#token').click();
$('#edit-provider').onclick=()=>{
  $('#settings-dialog').close();forceSetup=true;checkedConnection='';setupError='';
  if(api)send('workspace');refreshSetup();modeField.focus();
};
$('#forget-provider').onclick=()=>{
  modeField.value='existing';$('#provider-key').value='';$('#remember-key').checked=false;
  invalidateConnection();send('forgetProvider');
};
