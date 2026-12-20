'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {privateOAuth}=require('../lib/private-oauth'),{ids}=require('../lib/providers'),{oauth}=require('../lib/oauth');
for(const s of ['yt','da'])test(s+': private build, cancel, override, refresh, restart, next login',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lsc-private-')),file=path.join(dir,'fake.json');
 const old=global.fetch;t.after(()=>{global.fetch=old;fs.rmSync(dir,{force:true,recursive:true})});
 a.equal(privateOAuth(ids,file)(s),'');
 fs.writeFileSync(file,JSON.stringify({[s]:{client:ids[s],secret:'fixture-default'}}));
 a.equal(privateOAuth({...ids,[s]:'other'},file)(s),'');
 const sent=[],logs=[],data={};
 global.fetch=async(url,opts)=>{if(!opts.body)return Response.json({});sent.push(opts.body.get('client_secret'));return Response.json({access_token:'a',refresh_token:'r'})};
 const create=()=>oauth({env:{},cfg:()=>({}),getDefault:privateOAuth(ids,file),log:(...x)=>logs.push(x),connect:()=>{},get:k=>data[k],save:(k,v)=>data[k]=v});
 let o=create();const start=val=>{const u=new URL(o.start(s,val));a.equal(u.searchParams.has('client_secret'),false);return new URLSearchParams({state:u.searchParams.get('state'),code:'test'})};
 const cancelled=start('fixture-cancelled');o.cancel(s);await a.rejects(o.auth(cancelled,s));
 await o.auth(start(''),s);const q=start('fixture-once');await o.auth(q,s);await a.rejects(o.auth(q,s));
 data[s].expires=0;await o.token(s);o=create();data[s].expires=0;await o.token(s);await o.auth(start(''),s);
 a.deepEqual(sent,['fixture-default','fixture-once','fixture-default','fixture-default','fixture-default']);
 a.equal(o.info()[s].configuration,undefined);a.doesNotMatch(JSON.stringify([logs,data,o.info()]),/fixture-/);
});
test('default build: no private file included',()=>{
 const config=require('../package.json').build;
 a.ok(!config.files.some(f=>['*','**','**/*','oauth.private.json','*.json'].includes(f)));
 a.ok(!config.extraResources);
});
