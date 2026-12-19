'use strict';
const { json } = require('./oauth');
const WS_URL='wss://centrifugo.donationalerts.com/connection/websocket';
async function donationAlertsRealtime({token,push,status,live,WebSocketImpl=WebSocket}){
 const access=await token('da');
 const profile=(await json('https://www.donationalerts.com/api/v1/user/oauth',{headers:{Authorization:'Bearer '+access}})).data;
 if(!profile?.id||!profile.socket_connection_token)throw Error('DonationAlerts profile does not contain id/socket_connection_token');
 const ws=new WebSocketImpl(WS_URL);let clientId,channel='$alerts:donation_'+profile.id;
 await new Promise((resolve,reject)=>{let done=false;const finish=(e)=>{if(done)return;done=true;e?reject(e):resolve()};const timer=setTimeout(()=>finish(Error('DonationAlerts Centrifugo timeout')),12000);ws.onerror=()=>{clearTimeout(timer);finish(Error('DonationAlerts Centrifugo WebSocket error'))};ws.onclose=()=>{if(!done)finish(Error('DonationAlerts Centrifugo closed'))};ws.onopen=()=>ws.send(JSON.stringify({params:{token:profile.socket_connection_token},id:1}));ws.onmessage=async ev=>{try{const m=JSON.parse(ev.data);if(m.error)throw Error(m.error.message||'Centrifugo error');if(m.id===1){clientId=m.result?.client;if(!clientId)throw Error('Centrifugo client id missing');const r=await json('https://www.donationalerts.com/api/v1/centrifuge/subscribe',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({channels:[channel],client:clientId})});const channelToken=r.data?.[0]?.token||r.data?.token;if(!channelToken)throw Error('DonationAlerts channel token missing');ws.send(JSON.stringify({method:'subscribe',params:{channel,token:channelToken},id:2}))}else if(m.id===2){clearTimeout(timer);status('online');finish()}else if(m.result?.publication?.data&&live())push(m.result.publication.data)}catch(e){clearTimeout(timer);finish(e)}}});
 return {ws,channel,close:()=>ws.close()};
}
module.exports={donationAlertsRealtime,WS_URL};
