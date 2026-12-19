'use strict';
const {checkDir}=require('./logger');const fs=require('node:fs');const path=require('node:path');
module.exports=async function actions({win,dialog,shell,clipboard,cfg,save,logger,defaultDir},op,ids){
 switch(op){
  case 'logs:list':return logger.list();
  case 'logs:folder':case 'logs:reset':{let folder='';if(op==='logs:folder'){const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(r.canceled||!r.filePaths[0])return '';folder=r.filePaths[0]}checkDir(folder||defaultDir);const old=cfg.logDir;cfg.logDir=folder;try{save()}catch(e){cfg.logDir=old;throw e}logger.log('info','storage','folder');return logger.directory()}
  case 'logs:path':return logger.directory();
  case 'logs:open':{fs.mkdirSync(logger.directory(),{recursive:true});const error=await shell.openPath(logger.directory());if(error)throw Error(error);return}
  case 'logs:clear':{
   const folder=logger.directory();fs.mkdirSync(folder,{recursive:true});
   for(const name of ['technical.log.jsonl','technical.log.jsonl.1']){const target=path.join(folder,name);try{fs.rmSync(target,{force:true})}catch(e){throw Object.assign(Error('Не удалось очистить технический журнал / Cannot clear technical log'),{code:e.code})}}
   logger.log('info','storage','folder');return true;
  }
  case 'logs:copy':case 'logs:export':{if(!Array.isArray(ids)||ids.length>500)throw Error('Selection');const rows=logger.list().filter(e=>ids.includes(e.id));if(!rows.length)throw Error('Нет записей / No entries');const text=rows.map(e=>JSON.stringify(e)).join('\n')+'\n';if(op==='logs:copy'){clipboard.writeText(text);return true}const r=await dialog.showSaveDialog(win,{defaultPath:'Live-Stream-Control-diagnostics.jsonl',filters:[{name:'JSON Lines',extensions:['jsonl']}]});if(!r.canceled&&r.filePath){await fs.promises.writeFile(r.filePath,text,{mode:0o600});return true}return false}
 }
 throw Error('Unknown log action');
};
