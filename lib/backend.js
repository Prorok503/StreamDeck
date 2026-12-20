'use strict';
const {isIPv4}=require('node:net');
const {json}=require('./oauth');

function origin(value){
  const bad=()=>Error('Backend URL: http://127.0.0.1:17900 или частный IPv4 / private IPv4');
  if(typeof value!=='string'||!/^https?:\/\/(?:localhost|[0-9.]+)(?::[0-9]+)?\/?$/i.test(value.trim()))throw bad();
  let u;
  try{u=new URL(value.trim())}catch{throw bad()}
  if(u.hostname==='localhost')u.hostname='127.0.0.1';
  if(!isIPv4(u.hostname)||u.port==='0'||! /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(u.hostname))throw bad();
  return u.origin;
}

// One atomic record. The endpoint is public, but the encrypted token is bound to it.
function backend({safeStorage,read,write,legacyUrl=''}){
  const filename='backend.local.json';
  let entry=read(filename,null)??{url:legacyUrl};
  if(entry.url){try{entry.url=origin(entry.url)}catch{entry={url:''}}}
  const info=()=>({url:entry.url||'',tokenSet:!!entry.encrypted});
  function set({url,token='',clear=false}){
    url=origin(url);
    if(typeof token!=='string'||token.length>4096||/[\r\n]/.test(token))throw Error('Backend token');
    token=token.trim();
    const next={url};
    if(!clear&&token){
      if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable');
      next.encrypted=safeStorage.encryptString(JSON.stringify({url,token})).toString('base64');
    }else if(!clear&&url===entry.url)next.encrypted=entry.encrypted;
    write(filename,next);
    entry=next;
    return info();
  }
  async function health(){
    const record=entry,url=origin(record.url);
    const h=await json(url+'/health',{redirect:'error'});
    if(h?.ok!==true||h.service!=='Live Stream Control Backend'||entry!==record)throw Error('Backend: неверный ответ / unexpected response');
    const headers={};
    if(record.encrypted){
      try{
        if(!safeStorage.isEncryptionAvailable())throw Error();
        const data=JSON.parse(safeStorage.decryptString(Buffer.from(record.encrypted,'base64')));
        if(data.url!==url||!data.token)throw Error();
        headers.Authorization='Bearer '+data.token;
      }catch{throw Error('Backend: введите токен заново / re-enter token')}
    }
    const c=await json(url+'/api/config',{redirect:'error',headers});
    if(entry!==record||!isIPv4(c?.bind)||!Number.isInteger(c.port))throw Error('Backend config');
    return {ok:true,bind:c.bind,port:c.port,addresses:Array.isArray(c.addresses)?c.addresses.filter(isIPv4):[]};
  }
  return {info,set,health};
}
module.exports={backend,origin};
