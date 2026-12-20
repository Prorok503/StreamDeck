'use strict';
// Only the local broker accepts OAuth grants. Never forward arbitrary IPC fields.
function grantBody(provider,p){
  if(!['yt','da'].includes(provider))throw Error('Platform');
  const {grant_type,client_id}=p;
  const body={provider,grant_type,client_id};
  if(grant_type==='authorization_code'){
    body.code=p.code;
    body.redirect_uri=p.redirect_uri;
    if(provider==='yt')body.code_verifier=p.code_verifier;
  }else if(grant_type==='refresh_token'){
    body.refresh_token=p.refresh_token;
    if(provider==='da')body.scope=p.scope;
  }else throw Error('OAuth grant');
  if(Object.keys(p).some(k=>k==='provider'||!Object.hasOwn(body,k)))throw Error('Unexpected OAuth field');
  return JSON.stringify(body);
}
module.exports={grantBody};
