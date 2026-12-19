'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const permitted=new Set(('invalid_client unauthorized_client invalid_grant invalid_request invalid_scope unsupported_grant_type access_denied redirect_uri_mismatch invalid_token server_error temporarily_unavailable quotaExceeded liveChatEnded liveChatDisabled forbidden accessNotConfigured insufficientPermissions provider_error missing_client_secret missing_token timeout EADDRINUSE EACCES EPERM ENOSPC ENOENT ECONNRESET ECONNREFUSED ENOTFOUND ETIMEDOUT TimeoutError AbortError').split(' '));
const stages=new Set(('startup shutdown vault folder write failed update port hotkey metadata start cancel callback profile exchange authorized refresh off online offline connecting video_id no_live_chat service_error renderer').split(' '));
function checkDir(folder){fs.mkdirSync(folder,{recursive:true});const probe=path.join(folder,'.lsc-'+randomUUID());fs.writeFileSync(probe,'',{flag:'wx',mode:0o600});fs.unlinkSync(probe)}
function createLogger({getDir,notify,enabled=()=>true}){
 const memory=[];let id=0,failed=false;const directory=()=>path.resolve(getDir()),file=()=>path.join(directory(),'technical.log.jsonl');
 function add(level,module,stage,error){const e={id:++id,at:new Date().toISOString(),level:['debug','info','warn','error'].includes(level)?level:'info',module:({tw:'Twitch',yt:'YouTube',da:'DonationAlerts',storage:'Storage',widgets:'Widgets',app:'App',audio:'Audio'})[module]||'App',stage:stages.has(stage)?stage:'failed'};if(Number.isInteger(error?.status)&&error.status>=100&&error.status<=599)e.status=error.status;const reason=[error?.reason,error?.code,error?.cause?.code,error?.name].find(x=>permitted.has(x));if(reason)e.reason=reason;memory.push(e);if(memory.length>500)memory.shift();try{notify?.(e)}catch{}return e}
 function load(){try{const rows=fs.readFileSync(file(),'utf8').split(/\r?\n/).filter(Boolean).slice(-500);for(const row of rows){const e=JSON.parse(row);if(e&&typeof e==='object'){e.id=++id;memory.push(e)}}}catch{}}
 function log(level,module,stage,error){const e=add(level,module,stage,error);if(!enabled())return e;try{fs.mkdirSync(directory(),{recursive:true});const f=file();if(fs.existsSync(f)&&fs.statSync(f).size>=2097152){fs.rmSync(f+'.1',{force:true});fs.renameSync(f,f+'.1')}fs.appendFileSync(f,JSON.stringify(e)+'\n',{mode:0o600});failed=false}catch(err){if(!failed)add('error','storage','write',err);failed=true}return e}
 function list(){load();return memory.slice(-500)}
 function clear(){memory.length=0;try{fs.rmSync(file(),{force:true})}catch{}}
 load();return {directory,log,list,clear,file};
}
module.exports={createLogger,checkDir};
