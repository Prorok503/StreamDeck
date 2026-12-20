'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setImmediate:turn}=require('node:timers/promises');
const {oauth}=require('../lib/oauth');
const {services}=require('../lib/services');
const {clean}=require('../lib/core');

for(const s of ['da','yt'])test(s+': refresh retains the grant credential only for the saved session',async t=>{
  const calls=[],logs=[];
  let account,defaultValue='fixture-default',failSave=false;
  const ctx={env:{},cfg:()=>({}),getDefault:()=>defaultValue,get:()=>account,
    save:(_,v)=>{if(failSave)throw Error('vault');account=v},connect:()=>{},log:(...args)=>logs.push(args)};
  const auth=oauth(ctx);
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    if(!body)return Response.json({});
    calls.push(body);
    return Response.json({access_token:'access',refresh_token:'renew',expires_in:3600});
  });
  function login(value){
    const {searchParams}=new URL(auth.start(s,value));
    return auth.auth(new URLSearchParams({state:searchParams.get('state'),code:'code'}),s);
  }
  await login();
  defaultValue='';
  failSave=true;
  await assert.rejects(login('fixture-replacement'),/vault/);
  failSave=false;
  account.expires=0;
  await Promise.all([auth.token(s),auth.token(s)]);
  assert.deepEqual(calls.map(b=>b.get('client_secret')),['fixture-default','fixture-replacement','fixture-default']);
  assert.equal(calls[2].get('scope'),s==='da'?'oauth-user-show oauth-donation-index oauth-donation-subscribe':null);
  assert.doesNotMatch(JSON.stringify([logs,account,auth.info()]),/fixture-/);
  account.expires=0;
  await assert.rejects(oauth(ctx).token(s),{reason:'missing_client_secret'});
  auth.forget(s);
  await assert.rejects(auth.token(s),{reason:'missing_client_secret'});
  defaultValue='fixture-restart';
  await oauth(ctx).token(s);
  assert.equal(calls.at(-1).get('client_secret'),defaultValue);
});

test('DA runtime: socket delivery, polling fallback, deduplication, reconnect and stop',async t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']});
  const channel='$alerts:donation_7',events=[],states=[],sockets=[],requests=[];
  const gift={id:2,username:'donor',amount:25,currency:'RUB',message:'hello'};
  let page=[{id:1}];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push(url);
    if(url.endsWith('/alerts/donations'))return Response.json({data:page});
    if(url.endsWith('/user/oauth'))return Response.json({data:{id:7,socket_connection_token:'socket'}});
    if(url.endsWith('/centrifuge/subscribe'))return Response.json({channels:[{channel,token:'signed'}]});
    throw Error('unexpected endpoint');
  });
  class Socket{
    constructor(){sockets.push(this);this.sent=[]}
    send(data){this.sent.push(JSON.parse(data))}
    close(){this.closed=true}
    receive(result,id){return this.onmessage({data:JSON.stringify({result,id})})}
  }
  const runtime=services({token:async()=> 'access',WebSocketImpl:Socket,
    status:(s,v)=>states.push([s,v]),push:e=>events.push(clean(e))});
  t.after(()=>runtime.stop('da'));
  async function tick(ms){t.mock.timers.tick(ms);await turn()}
  runtime.start('da');
  await tick(1);
  const ws=sockets[0];
  ws.onopen();
  await ws.receive({client:'client-id'},1);
  assert.deepEqual(ws.sent[1],{id:2,method:1,params:{channel,token:'signed'}});
  await ws.receive({type:1,channel});
  assert.deepEqual(states.at(-1),['da','online']);
  await ws.receive({channel:'$alerts:donation_8',data:{data:{id:3}}});
  await ws.receive({channel,data:{data:gift}});
  assert.deepEqual(events.map(e=>[e.type,e.source,e.name,e.text]),[['donation','DonationAlerts','donor','25 RUB · hello']]);
  const late=ws.onmessage;
  ws.onclose();
  assert.deepEqual(states.at(-1),['da','polling']);
  page=[{id:3,username:'missed'},gift,...page];
  await tick(15000);
  assert.deepEqual(events.map(e=>e.name),['donor','missed']);
  await tick(15000);
  assert.equal(sockets.length,2);
  runtime.stop('da');
  assert.ok(sockets.every(ws=>ws.closed));
  const count=requests.length;
  await late({data:JSON.stringify({result:{channel,data:{data:{id:4}}}})});
  await tick(60000);
  assert.equal(requests.length,count);
  assert.equal(events.length,2);
  assert.deepEqual(states.at(-1),['da','off']);
});
