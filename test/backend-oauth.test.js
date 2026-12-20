'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {backend}=require('../lib/backend');
test('backend OAuth broker sends provider and token exchange fields without a secret',async()=>{
  const db={},calls=[];const memory=new Map();const safeStorage={isEncryptionAvailable:()=>true,encryptString:v=>{memory.set('x',v);return Buffer.from('x')},decryptString:()=>memory.get('x')};
  const b=backend({safeStorage,read:k=>db[k],write:(k,v)=>db[k]=v});b.set({url:'http://127.0.0.1:17900',token:'a'.repeat(32)});
  const old=global.fetch;global.fetch=async(url,options)=>{calls.push([url,options]);return Response.json({access_token:'a',refresh_token:'r',expires_in:3600})};
  try{const result=await b.token('yt',{grant_type:'authorization_code',client_id:'id',code:'c',redirect_uri:'http://127.0.0.1:17835/',code_verifier:'v'.repeat(43)});assert.equal(result.access_token,'a');assert.equal(calls[0][0],'http://127.0.0.1:17900/api/oauth/token');const body=JSON.parse(calls[0][1].body);assert.equal(body.provider,'yt');assert.equal(Object.hasOwn(body,'client_secret'),false);assert.equal(calls[0][1].headers.Authorization,'Bearer '+'a'.repeat(32))}finally{global.fetch=old}
});
