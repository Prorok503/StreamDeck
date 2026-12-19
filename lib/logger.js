'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
// Diagnostics contain only application-controlled labels, HTTP status and allowlisted codes.
const permitted=new Set(('invalid_client unauthorized_client invalid_grant invalid_request invalid_scope unsupported_grant_type access_denied redirect_uri_mismatch invalid_token server_error temporarily_unavailable quotaExceeded liveChatEnded liveChatDisabled forbidden accessNotConfigured insufficientPermissions provider_error missing_client_secret missing_token timeout EADDRINUSE EACCES EPERM ENOSPC ENOENT ECONNRESET ECONNREFUSED ENOTFOUND ETIMEDOUT TimeoutError AbortError').split(' '));
const stages=new Set(('startup shutdown vault folder write failed update port hotkey metadata start cancel callback profile exchange authorized refresh off online offline connecting video_id no_live_chat service_error renderer').split(' '));
const modules=new Map(Object.entries({tw:'Twitch',yt:'YouTube',da:'DonationAlerts',storage:'Storage',widgets:'Widgets',app:'App',audio:'Audio'}));
function checkDir(folder){
  fs.mkdirSync(folder,{recursive:true});
  const probe=path.join(folder,'.lsc-'+randomUUID());
  fs.writeFileSync(probe,'',{flag:'wx',mode:0o600});fs.unlinkSync(probe);
}
function createLogger({getDir,notify,enabled=()=>true}){
  const memory=[];let id=0,failed=false;
  const directory=()=>path.resolve(getDir());
  const file=()=>path.join(directory(),'technical.log.jsonl');
  function add(level,module,stage,error){
    const entry={id:++id,at:new Date().toISOString(),level:['debug','info','warn','error'].includes(level)?level:'info',module:modules.get(module)||'App',stage:stages.has(stage)?stage:'failed'};
    if(Number.isInteger(error?.status)&&error.status>=100&&error.status<=599)entry.status=error.status;
    const reason=[error?.reason,error?.code,error?.cause?.code,error?.name].find(x=>permitted.has(x));
    if(reason)entry.reason=reason;
    memory.push(entry);if(memory.length>500)memory.shift();
    try{notify?.(entry)}catch{}return entry;
  }
  function log(level,module,stage,error){
    const entry=add(level,module,stage,error);
    if(!enabled())return;
    try{
      fs.mkdirSync(directory(),{recursive:true});const f=file();
      if(fs.existsSync(f)&&fs.statSync(f).size>=2097152){fs.rmSync(f+'.1',{force:true});fs.renameSync(f,f+'.1')}
      fs.appendFileSync(f,JSON.stringify(entry)+'\n',{mode:0o600});failed=false;
    }catch(e){if(!failed)add('error','storage','write',e);failed=true}
  }
  function clear(){memory.length=0;id=0;failed=false;try{notify?.({cleared:true})}catch{}}
  function list(ids){if(ids===undefined)return memory.slice();const selected=new Set(ids);return memory.filter(e=>selected.has(e.id))}
  return {directory,log,list,clear};
}
module.exports={createLogger,checkDir};
