'use strict';
const {test}=require('node:test'), a=require('node:assert/strict');
const {oauth}=require('../lib/oauth'), {ids}=require('../lib/providers');
const {clientDefaults}=require('../lib/client-defaults');
const {flows}=require('../lib/callback');
function setup(t,env={}){
  const db={},accounts={},sent=[],logs=[],memory=new Map();
  // Opaque handles stand in for safeStorage. No OS or live credentials used.
  const safeStorage={isEncryptionAvailable:()=>true,encryptString:v=>{
    const key=String(memory.size);memory.set(key,v);return Buffer.from(key);
  },decryptString:b=>memory.get(b.toString())};
  const options={safeStorage,read:k=>db[k],write:(k,v)=>db[k]=v,ids};
  const store=clientDefaults(options);
  const auth=oauth({env,cfg:()=>({}),getDefault:store.get,get:s=>accounts[s],save:(s,v)=>accounts[s]=v,connect:()=>{},log:(...args)=>logs.push(args)});
  const original=global.fetch;
  t.after(()=>global.fetch=original);
  global.fetch=async(url,opts)=>{
    if(!opts.body)return Response.json({});
    const secret=opts.body.get('client_secret');sent.push([opts.body.get('grant_type'),secret]);
    if(secret==='rejected-test')return Response.json({error:'invalid_client'},{status:400});
    return Response.json({access_token:'dummy',refresh_token:'renew',expires_in:3600});
  };
  function begin(s,value){
    const url=new URL(auth.start(s,value));
    a.equal(url.searchParams.has('client_secret'),false);
    return new URLSearchParams({state:url.searchParams.get('state'),code:'code'});
  }
  return {auth,store,accounts,begin,sent,db,logs,options,original};
}
for(const s of ['yt','da']){
  test(s+': default, one attempt, refresh, next sign-in',async t=>{
    const {store,auth,accounts,begin,sent,db,logs}=setup(t);
    store.set(s,'local-test');
    await auth.auth(begin(s,'   '),s);
    const q=begin(s,' once-test ');await auth.auth(q,s);await a.rejects(auth.auth(q,s));
    accounts[s].expires=0;await auth.token(s);await auth.auth(begin(s),s);
    a.deepEqual(sent,[['authorization_code','local-test'],['authorization_code','once-test'],['refresh_token','local-test'],['authorization_code','local-test']]);
    a.equal(store.get(s),'local-test');a.doesNotMatch(JSON.stringify([db,accounts,auth.info(),logs]),/once-test|local-test/);
  });
  test(s+': manual-only success has no stale warning; refresh needs a real default',async t=>{
    const {auth,accounts,begin,sent}=setup(t);
    await auth.auth(begin(s,'once-test'),s);
    a.equal(auth.info()[s].connected,true);a.equal(auth.info()[s].configuration,undefined);
    accounts[s].expires=0;await a.rejects(auth.token(s),{reason:'missing_client_secret'});
    a.throws(()=>begin(s),{reason:'missing_client_secret'});a.equal(sent.length,1);
  });
  test(s+': cancel and provider rejection do not overwrite defaults',async t=>{
    const {auth,store,begin,sent}=setup(t);store.set(s,'saved-test');
    const q=begin(s,'cancel-test');auth.cancel(s);await a.rejects(auth.auth(q,s));
    await a.rejects(auth.auth(begin(s,'rejected-test'),s),{reason:'invalid_client'});
    await auth.auth(begin(s),s);a.deepEqual(sent.map(x=>x[1]),['rejected-test','saved-test']);
  });
}
test('Windows store interface: restart, service & ID isolation, no plaintext fallback',t=>{
  const {options,store}=setup(t);store.set('yt','local-test');
  a.equal(clientDefaults(options).get('yt'),'local-test');a.equal(store.get('da'),'');
  a.equal(clientDefaults({...options,ids:{yt:'other'}}).get('yt'),'');
  store.clear('yt');a.equal(store.get('yt'),'');options.safeStorage.isEncryptionAvailable=()=>false;
  a.throws(()=>store.set('da','test'));a.throws(()=>store.set('tw','test'));
});
test('Twitch stays secret-free',async t=>{
  const {auth,begin,sent}=setup(t);await auth.auth(begin('tw'), 'tw');a.equal(sent[0][1],null);
});
test('local HTTP callback with simulated provider; environment fallback after clearing local default',async t=>{
  const env={YOUTUBE_CLIENT_SECRET:'env-test',YOUTUBE_REDIRECT_URI:'http://127.0.0.1:29864/'};
  const {store,auth,original,sent,begin}=setup(t,env);store.set('yt','local-test');
  let url;const flow=flows({env,auth,open:u=>url=new URL(u),notice:()=>{},changed:()=>{},focus:()=>{}});
  t.after(()=>flow.shutdown());await flow.begin('yt');
  const callback=new URL(env.YOUTUBE_REDIRECT_URI);callback.searchParams.set('state',url.searchParams.get('state'));callback.searchParams.set('code','test');
  const res=await original(callback);a.equal(res.status,200);await res.text();a.deepEqual(flow.pending(),[]);
  store.clear('yt');await auth.auth(begin('yt'),'yt');a.deepEqual(sent.map(x=>x[1]),['local-test','env-test']);
});
