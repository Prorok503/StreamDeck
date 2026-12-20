'use strict';
const {test}=require('node:test'), a=require('node:assert/strict');
const {oauth}=require('../lib/oauth'), {ids}=require('../lib/providers');
const {clientDefaults}=require('../lib/client-defaults');
const {flows}=require('../lib/callback');
function setup(t,env={}){
 const db={},accounts={},sent=[],logs=[],memory=new Map();const safeStorage={isEncryptionAvailable:()=>true,encryptString:v=>{const key=String(memory.size);memory.set(key,v);return Buffer.from(key)},decryptString:b=>memory.get(b.toString())};const options={safeStorage,read:k=>db[k],write:(k,v)=>db[k]=v,ids},store=clientDefaults(options);const backend={token:async(s,p)=>{sent.push([s,p.grant_type]);return {access_token:'dummy',refresh_token:'renew',expires_in:3600}}};const auth=oauth({env,cfg:()=>({}),backend,getDefault:store.get,get:s=>accounts[s],save:(s,v)=>accounts[s]=v,connect:()=>{},log:(...args)=>logs.push(args)});const original=global.fetch;t.after(()=>global.fetch=original);global.fetch=async()=>Response.json({access_token:'dummy',refresh_token:'renew',expires_in:3600});function begin(s,value){const u=new URL(auth.start(s,value));a.equal(u.searchParams.has('client_secret'),false);return new URLSearchParams({state:u.searchParams.get('state'),code:'code'})}return {auth,store,accounts,begin,sent,db,logs,original,options};
}
for(const s of ['yt','da'])test(s+': backend receives code and refresh without secret',async t=>{const {auth,accounts,begin,sent}=setup(t);await auth.auth(begin(s,'manual-secret'),s);accounts[s].expires=0;await auth.token(s);a.deepEqual(sent,[[s,'authorization_code'],[s,'refresh_token']]);});
test('Twitch remains direct and secret-free',async t=>{const {auth,begin}=setup(t);await auth.auth(begin('tw'),'tw');});
test('backend mode does not persist or log a client secret',async t=>{const {auth,accounts,begin,db,logs}=setup(t);await auth.auth(begin('yt','secret-not-stored'), 'yt');a.doesNotMatch(JSON.stringify([db,accounts,logs]),/secret-not-stored/)});
