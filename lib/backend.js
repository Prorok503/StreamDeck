'use strict';
const {isIPv4}=require('node:net');
const {json}=require('./oauth');
const {grantBody}=require('./backend-oauth');
const valid=t=>typeof t==='string'&&/^[A-Za-z0-9._~-]{32,4096}$/.test(t);
function origin(value){
  const m=typeof value==='string'&&/^http:[/][/](?:localhost|127[.]0[.]0[.]1):([1-9][0-9]{3,4})[/]?$/i.exec(value.trim());
  if(!m||+m[1]<1024||+m[1]>65535)throw Error('Backend URL');
  return 'http://127.0.0.1:'+m[1];
}
function backend({safeStorage,read,write,legacyUrl=''}){
  const file='backend.local.json';
  let entry=read(file,null)??{url:legacyUrl};
  try{entry={url:origin(entry.url),encrypted:entry.encrypted}}catch{entry={url:''}}
  const info=()=>({url:entry.url,tokenSet:!!entry.encrypted});
  function set({url,token='',clear=false}){
    const next={url:origin(url)};
    if(!clear){
      if(token===''){
        if(next.url!==entry.url||!entry.encrypted)throw Error('Backend token required');
        return info();
      }
      if(!valid(token))throw Error('Backend token format');
      if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable');
      next.encrypted=safeStorage.encryptString(JSON.stringify({url:next.url,token})).toString('base64');
    }
    write(file,next);
    entry=next;
    return info();
  }
  function headers(record){
    try{
      if(record!==entry||!record.encrypted||!safeStorage.isEncryptionAvailable())throw Error();
      const data=JSON.parse(safeStorage.decryptString(Buffer.from(record.encrypted,'base64')));
      if(data.url!==origin(record.url)||!valid(data.token))throw Error();
      return {Authorization:'Bearer '+data.token};
    }catch{throw Error('Backend: введите токен заново / re-enter token')}
  }
  async function health(){
    const record=entry,url=origin(record.url);
    const h=await json(url+'/health',{redirect:'error'});
    if(h?.ok!==true||h.service!=='Live Stream Control Backend'||entry!==record)throw Error('Backend response');
    const c=await json(url+'/api/config',{redirect:'error',headers:headers(record)});
    if(entry!==record||!isIPv4(c?.bind)||!Number.isInteger(c.port))throw Error('Backend config');
    return {ok:true,bind:c.bind,port:c.port,addresses:Array.isArray(c.addresses)?c.addresses.filter(isIPv4):[]};
  }
  async function token(provider,p){
    const record=entry,url=origin(record.url);
    const result=await json(url+'/api/oauth/token',{method:'POST',redirect:'error',
      headers:{...headers(record),'Content-Type':'application/json'},body:grantBody(provider,p)});
    if(entry!==record||!result?.access_token)throw Error('Backend OAuth response');
    const {access_token,refresh_token,scope,expires_in}=result;
    return {access_token,refresh_token,scope,expires_in};
  }
  return {info,set,health,token};
}
module.exports={backend,origin};
