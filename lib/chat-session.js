'use strict';
const {clean}=require('./core');
const {moderationScopes}=require('./providers');
const durations=[1,10,30,60,300,600,900,1800,3600,86400,604800,1209600];
const numeric=id=>typeof id==='string'&&/^[1-9]\d{0,24}$/.test(id);

// Keep provider identifiers in the main process only. Never trust bridge fields.
function chatSession({channel,permissions,enabled,token,client,confirm,request=fetch,changed}){
  let messages=[],stats={},analysisStart=0;
  const targets=new Map(),pending=new Set();
  function add(raw,meta){
    const e=clean(raw);
    if(meta&&e.source==='Twitch'&&e.type==='chat'&&numeric(meta.channel)&&meta.channel===channel()&&numeric(meta.user)&&
       typeof meta.message==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(meta.message)){
      targets.set(e.id,{channel:meta.channel,user:meta.user,message:meta.message});
      e.canModerate=meta.user!==meta.channel&&!e.roles.includes('broadcaster');
    }
    if(e.type!=='system'){
      const s=stats[e.source]??={chat:0,events:0};
      s[e.type==='chat'?'chat':'events']++;
    }
    messages.push(e);
    if(messages.length>300){targets.delete(messages.shift().id);analysisStart=Math.max(0,analysisStart-1)}
    return e;
  }
  function clear(analyticsOnly=false){
    if(!analyticsOnly){messages=[];targets.clear()}
    stats={};analysisStart=messages.length;changed();
  }
  function remove({channel:room,user,message,all}){
    if(!numeric(room)||!(all===true||numeric(user)||message))return;
    let removed=0;
    messages=messages.filter((e,index)=>{
      const m=targets.get(e.id);
      if(!m||m.channel!==room||!(all===true||(message?m.message===message:m.user===user)))return true;
      if(index<analysisStart)removed++;
      targets.delete(e.id);return false;
    });
    analysisStart-=removed;changed();
  }
  async function moderate(id,action,seconds){
    const m=targets.get(id),e=messages.find(x=>x.id===id);
    const del=action==='delete',timeout=action==='timeout';
    if(!del&&!timeout&&action!=='ban')throw Error('Twitch: неверное действие / Invalid action');
    if(timeout?!durations.includes(seconds):seconds!=null)throw Error('Twitch: время / Duration');
    const check=()=>{
      if(!m||!e?.canModerate||targets.get(id)!==m||channel()!==m.channel)throw Error('Twitch: сообщение недоступно / Message unavailable');
      if(!enabled()||!permissions()?.includes(moderationScopes[del?0:1]))throw Error('Twitch: включите модерацию и повторите вход / Enable moderation and reconnect');
    };
    check();
    const lock=m.channel+':'+m.user;
    if(pending.has(lock))throw Error('Twitch: операция выполняется / Busy');
    pending.add(lock);
    try{
      if(!await confirm(e,action,seconds))return false;
      check();const access=await token('tw');check();
      const query=new URLSearchParams({broadcaster_id:m.channel,moderator_id:m.channel});
      const options={method:del?'DELETE':'POST',headers:{'Client-Id':client,Authorization:'Bearer '+access},signal:AbortSignal.timeout(12000),redirect:'error'};
      if(del)query.set('message_id',m.message);
      else{
        options.headers['Content-Type']='application/json';
        options.body=JSON.stringify({data:{user_id:m.user,...(timeout?{duration:seconds}:{})}});
      }
      const r=await request('https://api.twitch.tv/helix/moderation/'+(del?'chat':'bans')+'?'+query,options);
      if(!r.ok)throw Error('Twitch HTTP '+r.status+([401,403].includes(r.status)?' · Повторите вход и проверьте права / Check permissions':' · Действие отклонено / Action rejected'));
      remove({channel:m.channel,...(del?{message:m.message}:{user:m.user})});return true;
    }finally{pending.delete(lock)}
  }
  return {add,clear,moderate,remove,get messages(){return messages},get stats(){return stats},get analysisStart(){return analysisStart}};
}
module.exports={chatSession,durations};
