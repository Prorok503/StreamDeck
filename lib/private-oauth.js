'use strict';
const fs=require('node:fs'),path=require('node:path');
function privateOAuth(ids,filename=path.join(__dirname,'..','oauth.private.json')){
  let entries;
  try{entries=JSON.parse(fs.readFileSync(filename,'utf8'))}
  catch(e){if(e.code==='ENOENT')return ()=>'';throw Error('Cannot read oauth.private.json')}
  return s=>{
    if(s!=='yt'&&s!=='da')return '';
    const c=entries?.[s];
    return c?.client===ids[s]&&typeof c.secret==='string'?c.secret.trim():'';
  };
}
module.exports={privateOAuth};
