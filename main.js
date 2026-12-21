'use strict';
const {app,BrowserWindow,dialog,safeStorage,Tray,Menu,shell,clipboard,ipcMain,globalShortcut,session}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {settings,matches,track}=require('./lib/core'),{serve}=require('./lib/server'),{oauth,rand}=require('./lib/oauth'),{flows}=require('./lib/callback'),{ids}=require('./lib/providers'),{createLogger}=require('./lib/logger');
const {chatSession,durations}=require('./lib/chat-session');
app.setName('Live Stream Control');
const dir=app.getPath('userData'),file=n=>path.join(dir,n),asset=n=>path.join(__dirname,'assets',n);
app.setAppLogsPath();const defaultDir=app.getPath('logs');
function read(n,f){try{return JSON.parse(fs.readFileSync(file(n),'utf8'))}catch{return f}}
function write(n,v){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file(n+'.tmp'),JSON.stringify(v));fs.renameSync(file(n+'.tmp'),file(n))}
const cfg=settings(read('settings.json',{}));Object.assign(cfg,ids);
const backend=require('./lib/backend').backend({safeStorage,read,write,legacyUrl:read('settings.json',{})?.backendUrl});
const local=require('./lib/client-defaults').clientDefaults({safeStorage,read,write,ids});
const bundled=require('./lib/private-oauth').privateOAuth(ids);
const key=read('urls.json',{view:rand(),write:rand()});let win,tray,server,popup,quitting=false,accounts={},svc,emo={},status={},epoch=0;
const save=()=>write('settings.json',cfg),url=id=>server.url+id,notify=(type,data)=>{if(win&&!win.isDestroyed())win.webContents.send('signal',{type,data})};
const logger=createLogger({getDir:()=>cfg.logDir||defaultDir,notify:e=>notify('logs',e)}),technical=logger.log;
function info(e){technical('error','app','failed',e);notify('notice',e?.message||String(e))}
function publicTrack({kind,title,id,album,seq}){return {kind,title,id,album,seq}}
function snapshot(){return {type:'init',styles:{chat:cfg.chat,obs:cfg.obs,events:cfg.events,music:cfg.events},lang:cfg.lang,filters:cfg.filters,track:cfg.queue[0]?publicTrack(cfg.queue[0]):null,volume:cfg.musicVol,emo,messages:chat.messages.slice(-100)}}
function desktopView(){return {...snapshot(),messages:chat.messages,stats:chat.stats,analysisStart:chat.analysisStart,moderation:cfg.moderation,durations}}
function sync(){server?.broadcast(snapshot());notify('view',desktopView())}
function persist(next){
  if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable');
  write('vault.json',safeStorage.encryptString(JSON.stringify(next)).toString('base64'));accounts=next;changed();
}
const auth=oauth({cfg:()=>cfg,log:technical,save:(s,t)=>persist({...accounts,[s]:t}),get:s=>accounts[s],connect:s=>svc.start(s),
  getDefault:s=>local.get(s)||bundled(s),backend,hasLocalDefault:s=>!!local.get(s)});
function accountInfo(){const data=auth.info();for(const s of authFlow.pending())data[s].pending=true;return data}
function changed(){notify('auth',accountInfo())}
const authFlow=flows({auth,open:u=>shell.openExternal(u),notice:(e,s)=>{technical('error',s,'callback',e);notify('notice',e.message)},changed,focus:show});
async function emotes(id){let n=++epoch,result=await require('./lib/emotes')(id,cfg.emotes,info);if(n===epoch){emo=result;sync()}}
function signal(s,v){
  if(status[s]===v)return;
  status[s]=v;notify('status',status);
  const normal=['online','off','connecting','offline','polling'].includes(v);
  const stage=normal?(v==='polling'?'online':v):v==='Video ID'?'video_id':v==='No active live chat'?'no_live_chat':'service_error';
  const http=/HTTP (\d{3}) · [^·]+ · (\w+)/.exec(v);
  technical(normal?'info':'error',s,stage,http?{status:Number(http[1]),reason:http[2]}:undefined);
  push({source:{tw:'Twitch',yt:'YouTube',da:'DonationAlerts'}[s],type:'system',text:v});
}
const chat=chatSession({
  channel:()=>svc.id(),permissions:()=>auth.info().tw.permissions,enabled:()=>cfg.moderation,
  token:auth.token,client:cfg.tw,changed:sync,
  async confirm(e,action,seconds){
    const en=cfg.lang==='en';
    const message={delete:en?'Delete this message?':'Удалить сообщение?',timeout:en?`Time out for ${seconds} s?`:`Таймаут на ${seconds} с?`,ban:en?'Ban permanently?':'Забанить навсегда?'}[action];
    const answer=await dialog.showMessageBox(win,{type:'warning',title:'Twitch',message,detail:e.name+'\n'+e.text.slice(0,240),buttons:en?['Cancel','Confirm']:['Отмена','Подтвердить'],defaultId:0,cancelId:0});
    return answer.response===1;
  }
});
svc=require('./lib/services').services({cfg:()=>cfg,token:auth.token,emotes,status:signal,push,remove:chat.remove});
function log(n,e,folder=dir){try{fs.mkdirSync(folder,{recursive:true});fs.appendFileSync(path.join(folder,n),JSON.stringify(e)+'\n')}catch(err){technical('error','storage','write',err)}}
function push(raw,meta){
  const e=chat.add(raw,meta);
  if(cfg.logs)log('streamdesk.log',e,logger.directory());
  if(cfg.history&&e.type==='chat')log('history.jsonl',e);
  server?.broadcast({type:'item',e});
  notify('view',{type:'item',e,stats:chat.stats,analysisStart:chat.analysisStart});
  cfg.pads.forEach((p,i)=>{if(matches(p,e))play(i)});
  if(e.type==='reward'&&e.source==='Twitch'&&cfg.rewardId&&cfg.rewardId===e.reward&&cfg.queue.length<100)try{enqueue(track(e.text))}catch(err){info(err)}
}
function enqueue(item){cfg.queue.push(item);playlist();if(item.kind==='YouTube'&&item.title==='YouTube · '+item.id)require('./lib/oauth').json('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+item.id)).then(x=>{if(x.title&&cfg.queue.includes(item)){item.title=String(x.title).slice(0,160);playlist()}}).catch(e=>technical('debug','yt','metadata',e))}
function playlist(){if(cfg.queue[0]&&!cfg.queue[0].seq)cfg.queue[0].seq=rand();save();sync();notify('queue',cfg.queue)}
const limits=new Map();function play(i){let p=cfg.pads[i];if(!p||!p.path||Date.now()-(limits.get(i)||0)<350)return;limits.set(i,Date.now());notify('sound',{url:pathToFileURL(p.path).href,volume:cfg.padVol,out:cfg.padOut})}
function bind(){globalShortcut.unregisterAll();cfg.pads.forEach((p,i)=>{if(p.trigger==='key'&&p.key)try{if(!globalShortcut.register(p.key,()=>play(i)))throw Error(p.key)}catch(error){technical('warn','app','hotkey',error);notify('notice','Hotkey: '+p.key)}})}
async function listenWidgets(port){let fresh=await serve({snapshot,push:e=>push(e),key:key.view,write:key.write},port);server?.close();server=fresh;cfg.port=port;save();popup?.close()}
function bounds(id){return cfg.geometry?read(id+'.json',{}):{}}
function remember(w,id){w.on('close',()=>{if(cfg.geometry)write(id+'.json',w.getNormalBounds())})}
function lock(w){w.webContents.setWindowOpenHandler(()=>({action:'deny'}));w.webContents.on('will-navigate',e=>e.preventDefault())}
function external(id){let w=popup;if(w&&!w.isDestroyed())return w.show();w=new BrowserWindow({width:450,height:630,...bounds(id),backgroundColor:'#151826',icon:asset('icon.ico'),autoHideMenuBar:true,alwaysOnTop:cfg.top,webPreferences:{partition:'persist:widgets',sandbox:true,backgroundThrottling:false}});lock(w);remember(w,id);w.on('closed',()=>popup=null);popup=w;w.loadURL(url(id))}
ipcMain.handle('action',async(ev,op,a,b)=>{
  if(!win||ev.sender!==win.webContents||ev.senderFrame!==win.webContents.mainFrame)throw Error('IPC');
  const platform=()=>{if(!['tw','da','yt'].includes(a))throw Error('Platform')};
  if(op.startsWith('logs:')){
    try{return await require('./lib/log-actions')({win,dialog,shell,clipboard,cfg,save,logger,defaultDir},op,a)}catch(e){technical('error','storage','failed',e);throw e}
  }
  switch(op){
    case 'init':return {dir,cfg:{...cfg,backendUrl:backend.info().url},backend:backend.info(),status,auth:accountInfo(),view:desktopView(),base:server.url,version:app.getVersion(),logDir:logger.directory()};
    case 'moderate':return chat.moderate(a,b?.action,b?.seconds);
    case 'clearAnalytics':return chat.clear(true);
    case 'clearMessages':return chat.clear();
    case 'backend:get':return backend.info();
    case 'backend:set':return backend.set(a);
    case 'backend:health':return backend.health();
    case 'oauth:setDefault':case 'oauth:clearDefault':{if(!['yt','da'].includes(a))throw Error('Platform');if(authFlow.pending().includes(a))throw Error('OAuth: сначала завершите вход / finish sign-in first');if(op==='oauth:setDefault')local.set(a,b);else local.clear(a);changed();return;}
    case 'set':{let[k,f]=a.split('.');if(!Object.hasOwn(cfg,k)||['port','queue','pads','lists','dir','tw','yt','da'].includes(k))throw Error('Setting');let target=f?cfg[k]:cfg,name=f||k;if(!Object.hasOwn(target,name)||typeof target[name]!==typeof b||typeof b==='object')throw Error('Value');target[name]=b;save();if(k==='emotes')emotes(svc.id());if(k==='top')popup?.setAlwaysOnTop(b);if(f||k==='lang'||k==='musicVol'||k==='moderation')sync();return;}
    case 'listen':await listenWidgets(a);return server.url;case 'copy':clipboard.writeText(a==='write'?url(''):url(a));return;
    case 'connect':platform();technical('info',a,'start');try{await authFlow.begin(a,{secret:String(b||'').trim()})}catch(e){technical('error',a,'start',e);throw Error(e.reason==='missing_client_secret'?e.message:'OAuth: '+(e.code||e.reason||'Проверьте настройки / Check settings'))}return;
    case 'cancel':platform();await authFlow.cancel(a);technical('info',a,'cancel');return;case 'resume':platform();return svc.start(a);
    case 'stop':{platform();await authFlow.cancel(a);svc.stop(a);if(b&&accounts[a]){const next={...accounts};delete next[a];persist(next);auth.forget(a)}return;}
    case 'demo':push({source:'Demo',name:'Alex',text:a==='chat'?'Всем привет! Hello, chat!':'★ Live Stream Control',roles:['subscriber'],highlight:true,color:'#ad92ff',type:a});return;case 'open':return external(a==='player'?'player':'chat');
    case 'file':{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Audio',extensions:['wav','mp3','ogg','flac','m4a']}]});return r.canceled?'':r.filePaths[0]}
    case 'pads':cfg.pads=a;save();bind();return;case 'play':play(a);return;case 'add':enqueue(track(a,b));return;case 'remove':cfg.queue.splice(a,1);playlist();return;case 'move':if(cfg.queue[a]&&a>0)cfg.queue.unshift(...cfg.queue.splice(a,1));playlist();return;
    case 'list':if(a&&!['__proto__','constructor','prototype'].includes(a)){if(b==='save')cfg.lists[a]=cfg.queue.slice();if(b==='delete')delete cfg.lists[a];if(b==='load'&&Object.hasOwn(cfg.lists,a))cfg.queue=cfg.lists[a].map(t=>({...t,seq:rand()}));playlist();}return cfg.lists;
    case 'reward':cfg.rewardId=await svc.reward(a,b);save();return cfg.rewardId;case 'clear':{let ses=session.fromPartition('persist:widgets');await ses.clearCache();await ses.clearStorageData();await session.defaultSession.clearCache();popup?.reload();return;}
    case 'data':return shell.openPath(dir);case 'local':{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Audio',extensions:['wav','mp3','ogg','flac']}]});if(!r.canceled){for(let p of r.filePaths)cfg.queue.push({kind:'Local',id:rand(),path:p,title:path.basename(p)});playlist();}return;}
    case 'update':try{return await check()}catch(e){technical('error','app','update',e);throw e}default:throw Error('Unknown action');
  }
});
let busy=false;async function check(){if(!app.isPackaged||!fs.existsSync(path.join(process.resourcesPath,'app-update.yml'))||fs.readFileSync(path.join(process.resourcesPath,'app-update.yml'),'utf8').includes('CHANGE_ME'))throw Error('NSIS + GitHub Releases');if(busy)return;busy=true;try{const u=require('electron-updater').autoUpdater;if(!u.listenerCount('error'))u.on('error',info);u.autoDownload=false;u.autoInstallOnAppQuit=false;const r=await u.checkForUpdates();if(!r?.isUpdateAvailable){notify('notice','Актуальная версия / Up to date');return;}const answer=await dialog.showMessageBox(win,{message:'Установить обновление? / Install update? '+r.updateInfo.version,buttons:['OK','Позже / Later'],cancelId:1});if(!answer.response){await u.downloadUpdate();quitting=true;u.quitAndInstall();}}finally{busy=false;}}
function show(){if(!win||win.isDestroyed())return;if(win.isMinimized())win.restore();win.show();win.focus()}
if(!app.requestSingleInstanceLock())app.quit();else{app.on('second-instance',show);app.on('before-quit',()=>{quitting=true});app.on('will-quit',()=>{void authFlow.shutdown();for(const s of ['tw','yt','da'])svc.stop(s);server?.close();globalShortcut.unregisterAll();technical('info','app','shutdown')});app.whenReady().then(async()=>{technical('info','app','startup');write('urls.json',key);let enc=read('vault.json','');if(enc)try{accounts=JSON.parse(safeStorage.decryptString(Buffer.from(enc,'base64')))}catch(e){technical('error','app','vault',e);dialog.showErrorBox('OAuth','Повторите вход / Sign in again')}try{await listenWidgets(cfg.port)}catch(e){technical('warn','widgets','port',e);let old=cfg.port;for(let i=0;i<15&&!server;i++)try{await listenWidgets(17845+i)}catch(error){technical('warn','widgets','port',error)}if(!server)throw Error('No port');dialog.showErrorBox('Port',old+' → '+cfg.port+' · Обновите адреса OBS / Change OBS URLs')}win=new BrowserWindow({width:1180,height:840,...bounds('main'),minWidth:865,minHeight:620,icon:asset('icon.ico'),autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}});lock(win);remember(win,'main');win.on('close',e=>{if(!quitting&&cfg.tray){e.preventDefault();win.hide()}else if(!quitting){quitting=true;app.quit()}});tray=new Tray(asset('tray.png'));tray.setToolTip('Live Stream Control');tray.on('click',show);tray.setContextMenu(Menu.buildFromTemplate([{label:'Live Stream Control',click:show},{label:'Выход / Exit',click:()=>app.quit()}]));session.fromPartition('persist:widgets').setPermissionRequestHandler((_w,_p,reply)=>reply(false));await win.loadFile(path.join(__dirname,'public/index.html'));bind();emotes();if(cfg.auto)for(const s of ['tw','yt','da'])if(auth.info()[s].connected)svc.start(s);if(cfg.update&&app.isPackaged)check().catch(info)}).catch(e=>{technical('error','app','startup',e);dialog.showErrorBox('Live Stream Control',e.message);app.quit()})}
