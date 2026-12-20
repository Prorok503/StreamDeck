'use strict';
const {json}=require('./oauth');
const API='https://www.donationalerts.com/api/v1';
const WS_URL='wss://centrifugo.donationalerts.com/connection/websocket';

async function request(token,path,signal,body){
  const access=await token('da');
  signal?.throwIfAborted();
  const headers={Authorization:'Bearer '+access};
  const opts={headers,redirect:'error'};
  if(signal)opts.signal=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  if(body){
    headers['Content-Type']='application/json';
    opts.method='POST';opts.body=JSON.stringify(body);
  }
  return json(API+path,opts);
}

// DonationAlerts uses the Centrifugo v2 JSON protocol. See https://www.donationalerts.com/apidoc
async function donationAlertsRealtime({token,push,status,live,signal,disconnected=()=>{},WebSocketImpl=globalThis.WebSocket}){
  const {data:profile}=await request(token,'/user/oauth',signal);
  if(!live()||signal?.aborted)throw Error('Cancelled');
  if(!profile?.id||!profile.socket_connection_token)throw Error('DonationAlerts profile');
  const channel='$alerts:donation_'+profile.id;
  const ws=new WebSocketImpl(WS_URL);
  return new Promise((resolve,reject)=>{
    let phase='connect',ping,pong,serial=2;
    const timeout=setTimeout(()=>end(),12000);
    const current=()=>phase!=='closed'&&live()&&!signal?.aborted;
    function close(){end(true)}
    function end(manual=false){
      if(phase==='closed')return;
      const ready=phase==='online';phase='closed';
      clearTimeout(timeout);clearTimeout(pong);clearInterval(ping);
      signal?.removeEventListener('abort',close);
      ws.onopen=ws.onmessage=ws.onclose=null;ws.onerror=()=>{};
      try{ws.close()}catch{}
      if(!ready)reject(Error('DonationAlerts connection failed'));
      else if(!manual&&live())disconnected();
    }
    function send(command){
      if(!current())return close();
      try{ws.send(JSON.stringify(command))}catch{end()}
    }
    signal?.addEventListener('abort',close,{once:true});
    ws.onerror=ws.onclose=()=>end();
    ws.onopen=()=>send({id:1,params:{token:profile.socket_connection_token}});
    async function message(m){
      if(!current())return close();
      if(m.error)throw Error('Centrifugo');
      if(!Object.keys(m).length)return send({});
      const r=m.result||{};
      if(m.id===1&&phase==='connect'){
        const client=r.client;
        if(!client)throw Error('Client');
        phase='sign';
        const response=await request(token,'/centrifuge/subscribe',signal,{channels:[channel],client});
        if(!current())return;
        const list=response.channels??response.data;
        const signed=Array.isArray(list)?list.find(x=>x.channel===channel)??(list.length===1&&!list[0].channel?list[0]:null):list;
        if(!signed?.token||(signed.channel&&signed.channel!==channel))throw Error('Channel');
        phase='subscribe';
        return send({id:2,method:1,params:{channel,token:signed.token}});
      }
      if(r.channel&&r.channel!==channel)return;
      if(phase==='subscribe'&&(m.id===2||(r.type===1&&r.channel===channel))){
        phase='online';clearTimeout(timeout);
        ping=setInterval(()=>{
          pong=setTimeout(()=>end(),10000);
          send({id:++serial,method:7,params:{}});
        },25000);
        status('online');resolve({ws,channel,close});return;
      }
      if(phase!=='online')return;
      if(m.id){if(m.id===serial)clearTimeout(pong);return}
      if(r.type===3||r.type===6||m.push?.disconnect||m.push?.unsubscribe)return end();
      if(m.push?.channel&&m.push.channel!==channel)return;
      if(r.type&&r.type!==0)return;
      const data=r.publication?.data??m.push?.pub?.data??r.data?.data??r.data;
      if(data?.id!=null)push(data);
    }
    ws.onmessage=async({data})=>{
      try{for(const line of String(data).split('\n'))if(line.trim())await message(JSON.parse(line))}
      catch{end()}
    };
  });
}

// Keep the history cursor across socket failures. The initial page is a baseline, not a replay.
function donations({token,push,status,live,WebSocketImpl,pollMs=15000,retryMs=30000}){
  const controller=new AbortController(),{signal}=controller;
  const active=()=>live()&&!signal.aborted;
  const seen=new Set();
  let retry,timer,first=true,online=false,historyOK=false;
  function accept(d,emit=true){
    if(!active()||d?.id==null)return;
    const id=String(d.id);
    if(seen.has(id))return;
    seen.add(id);
    if(seen.size>2000)seen.delete(seen.values().next().value);
    if(emit)push({type:'donation',source:'DonationAlerts',name:d.username||'Anonymous',text:[d.amount,d.currency].filter(v=>v!=null).join(' ')+(d.message?' · '+d.message:'')});
  }
  async function history(){
    if(!active())return;
    try{
      const {data}=await request(token,'/alerts/donations',signal);
      if(!active())return;
      if(!Array.isArray(data))throw Error('History');
      for(const d of data.slice().reverse())accept(d,!first);
      first=false;historyOK=true;
      if(!online)status('polling');
    }catch(e){
      historyOK=false;
      if(active()&&!online)status(e.reason?e.message:'DonationAlerts: history unavailable');
    }
    if(active())timer=setTimeout(history,pollMs);
  }
  function disconnected(){
    if(!active())return;
    online=false;status(historyOK?'polling':'connecting');
    clearTimeout(retry);retry=setTimeout(connect,retryMs);
  }
  function connect(){
    if(!active())return;
    donationAlertsRealtime({token,signal,live:active,push:accept,WebSocketImpl,disconnected,
      status:()=>{online=true;status('online')}
    }).catch(disconnected);
  }
  void history();connect();
  return {close(){controller.abort();clearTimeout(timer);clearTimeout(retry)}};
}
module.exports={donationAlertsRealtime,donations,WS_URL};
