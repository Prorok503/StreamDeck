'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {oauth}=require('../lib/oauth');
for(const s of ['yt','da'])test(s+': cancel, replay, provider failure, restart and no direct fallback',async t=>{
  const sent=[],logs=[],data={},direct=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{if(opts.body)direct.push(url);return Response.json({})});
  const backend={token:async(k,p)=>{sent.push([k,p]);if(p.code==='denied')throw Error('denied');return {access_token:'a',refresh_token:'r'}}};
  const ctx={env:{YOUTUBE_CLIENT_SECRET:'fixture-env',DONATIONALERTS_CLIENT_SECRET:'fixture-env'},cfg:()=>({}),getDefault:()=>{throw Error('unexpected legacy default')},log:(...x)=>logs.push(x),connect:()=>{},get:k=>data[k],save:(k,v)=>data[k]=v};
  let o=oauth({...ctx,backend});
  function start(code){const u=new URL(o.start(s,'fixture-once'));a.equal(u.searchParams.has('client_secret'),false);return new URLSearchParams({state:u.searchParams.get('state'),code})}
  const cancelled=start('cancelled');o.cancel(s);await a.rejects(o.auth(cancelled,s));
  const q=start('ok');await o.auth(q,s);await a.rejects(o.auth(q,s));
  const previous=data[s];await a.rejects(o.auth(start('denied'),s),/denied/);a.equal(data[s],previous);
  data[s].expires=0;await a.rejects(oauth(ctx).token(s),/not configured/);
  o=oauth({...ctx,backend});await o.token(s);await o.auth(start('next'),s);
  a.deepEqual(sent.map(([,p])=>p.code||p.grant_type),['ok','denied','refresh_token','next']);
  a.deepEqual(direct,[]);a.doesNotMatch(JSON.stringify([sent,logs,data,o.info()]),/fixture-|client_secret/);
});
test('default build: no private file included',()=>{const config=require('../package.json').build;a.ok(!config.files.some(f=>['*','**','**/*','oauth.private.json','*.json'].includes(f)));a.ok(!config.extraResources)});
