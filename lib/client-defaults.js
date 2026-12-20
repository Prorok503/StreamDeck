'use strict';
// Main process only. One encrypted file per service, bound to its Client ID.
function clientDefaults({safeStorage,read,write,ids}) {
  function file(s){
    if(s!=='yt'&&s!=='da')throw Error('Platform');
    return 'oauth-default-'+s+'.json';
  }
  function get(s){
    const encoded=read(file(s),null);
    if(!encoded)return '';
    try{
      if(!safeStorage.isEncryptionAvailable())return '';
      const v=JSON.parse(safeStorage.decryptString(Buffer.from(encoded,'base64')));
      return v.service===s && v.client===ids[s] && typeof v.secret==='string'?v.secret:'';
    }catch{return ''}
  }
  function set(s,value){
    const name=file(s);
    if(typeof value!=='string'||!value.trim()||value.length>4096)throw Error('Client Secret');
    if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable');
    const data={service:s,client:ids[s],secret:value.trim()};
    write(name,safeStorage.encryptString(JSON.stringify(data)).toString('base64'));
  }
  return {get,set,clear:s=>write(file(s),null)};
}
module.exports={clientDefaults};
