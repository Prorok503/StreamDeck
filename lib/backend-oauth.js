'use strict';
const {json}=require('./oauth');
function backendOAuth({backendUrl,backendToken}){
  const base=String(backendUrl||'').replace(/\\/$/,'');
  const headers=backendToken?{Authorization:'Bearer '+backendToken}:{};
  async function request(path,options={}){return json(base+path,{...options,headers:{'Content-Type':'application/json',...headers,...(options.headers||{})}})}
  return {list:()=>request('/api/oauth-secrets'),set:(provider,clientSecret)=>request('/api/oauth-secrets',{method:'POST',body:JSON.stringify({provider,clientSecret})}),remove:provider=>request('/api/oauth-secrets?provider='+encodeURIComponent(provider),{method:'DELETE'})};
}
module.exports={backendOAuth};
