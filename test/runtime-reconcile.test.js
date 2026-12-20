'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setImmediate:turn}=require('node:timers/promises');
const {oauth}=require('../lib/oauth');
const {services}=require('../lib/services');
const {clean}=require('../lib/core');

for(const s of ['da','yt'])test(s+': failed replacement retains saved session and concurrent refresh uses broker once',async t=>{
  const calls=[],logs=[];
  let account,failSave=false;
  const backend={token:async(k,p)=>{
    assert.equal(k,s);calls.push(p);
    if(p.grant_type==='refresh_token')return {access_token:'new'};
    return {access_token:'access',refresh_token:'renew-'+p.code,expires_in:3600};
  }};
  const ctx={env:{},cfg:()=>({}),backend,get:()=>account,
    save:(_,v)=>{if(failSave)throw Error('vault');account=v},connect:()=>{},log:(...args)=>logs.push(args)};
  const auth=oauth(ctx);
  t.mock.method(globalThis,'fetch',async()=>Response.json({}));
  function login(code){
    const {searchParams}=new URL(auth.start(s));
    return auth.auth(new URLSearchParams({state:searchParams.get('state'),code}),s);
  }
  await login('original');failSave=true;
  await assert.rejects(login('replacement'),/vault/);failSave=false;
  account.expires=0;
  assert.deepEqual(await Promise.all([auth.token(s),auth.token(s)]),['new','new']);
  assert.deepEqual(calls.map(p=>p.grant_type),['authorization_code','authorization_code','refresh_token']);
  assert.equal(calls[2].refresh_token,'renew-original');
  assert.equal(calls[2].scope,s==='da'?'oauth-user-show oauth-donation-index oauth-donation-subscribe':undefined);
  assert.equal(account.refresh_token,'renew-original');
  assert.doesNotMatch(JSON.stringify([logs,auth.info()]),/renew-|replacement/);
  account.expires=0;
  const refreshing=auth.token(s);account=null;auth.forget(s);
  await assert.rejects(refreshing,/cancelled/);assert.equal(account,null);
  await assert.rejects(auth.token(s),/required/);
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
