'use strict';
const crypto=require('node:crypto');
const {ids,providers,scopes}=require('./providers');
const {redirect}=require('./callback');
const rand=()=>crypto.randomBytes(32).toString('base64url');
const reasons=new Set(['invalid_client','unauthorized_client','invalid_grant','invalid_request','invalid_scope','unsupported_grant_type','access_denied','redirect_uri_mismatch','invalid_token','server_error','temporarily_unavailable','quotaExceeded','liveChatEnded','liveChatDisabled','forbidden','accessNotConfigured','insufficientPermissions','provider_not_configured','backend_token_required','unauthorized','local_only']);
function providerError(data,status,host){
  const raw=data?.error?.errors?.[0]?.reason||data?.error;
  const reason=reasons.has(raw)?raw:'provider_error';
  const hint={provider_not_configured:'Проверьте настройки провайдера на backend',backend_token_required:'Настройте LSC_BACKEND_TOKEN на backend',unauthorized:'Проверьте токен backend',invalid_client:'Проверьте настройки Client ID и backend',invalid_grant:'Повторите вход и проверьте Redirect URI',redirect_uri_mismatch:'Сверьте Redirect URI',access_denied:'Доступ отклонён'}[reason];
  return Object.assign(Error([status&&'HTTP '+status,host,reason,hint].filter(Boolean).join(' · ')),{status,reason});
}
async function json(url,o={}){
  const r=await fetch(url,{signal:AbortSignal.timeout(12000),...o});
  if(!r.ok){let data;try{data=await r.json()}catch{}throw providerError(data,r.status,new URL(url).hostname)}
  return r.json();
}
function oauth(ctx){
  const pending=new Map(),refreshing=new Map(),log=(...args)=>ctx.log?.(...args),env=ctx.env||process.env;
  function prepare(s){
    if(!Object.hasOwn(providers,s))throw Error('Platform');
    if(s!=='tw'&&ctx.backend?.info&&!ctx.backend.info().tokenSet)throw Object.assign(Error('Настройте backend / Configure backend'),{reason:'backend_not_configured'});
  }
  function start(s){
    prepare(s);
    const client_id=ids[s],state=rand(),verify=rand(),uri=redirect(s,env).href;
    if(!client_id||(s==='da'&&!/^[0-9]+$/.test(client_id)))throw Object.assign(Error('Client ID: '+s),{reason:'invalid_client'});
    const params={client_id,state,redirect_uri:uri,response_type:'code',scope:scopes(s,ctx.cfg()).join(' ')};
    if(s!=='da')Object.assign(params,{code_challenge_method:'S256',code_challenge:crypto.createHash('sha256').update(verify).digest('base64url')});
    if(s==='tw')params.force_verify='true';
    if(s==='yt')Object.assign(params,{access_type:'offline',prompt:'consent'});
    pending.set(s,{state,client_id,verify,uri,until:Date.now()+600000});
    return providers[s][0]+'?'+new URLSearchParams(params);
  }
  async function exchange(s,params){
    let t;
    if(s==='tw')t=await json(providers.tw[1],{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});
    else{
      if(!ctx.backend?.token)throw Error('Backend OAuth is not configured');
      t=await ctx.backend.token(s,params);
    }
    if(typeof t?.access_token!=='string'||!t.access_token)throw Object.assign(Error('Нет токена / Missing access token'),{reason:'missing_token'});
    return t;
  }
  async function profile(s,t,permissionList){
    let name={tw:'Twitch',yt:'YouTube',da:'DonationAlerts'}[s];
    try{
      const headers={Authorization:(s==='tw'?'OAuth ':'Bearer ')+t.access_token};
      if(s==='tw'){const v=await json('https://id.twitch.tv/oauth2/validate',{headers});name=v.login||v.user_name||name;permissionList=v.scopes||permissionList}
      if(s==='yt'){const v=await json('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers});name=v.items?.[0]?.snippet?.title||name}
      if(s==='da'){const v=await json('https://www.donationalerts.com/api/v1/user/oauth',{headers});name=v.data?.name||v.data?.username||name}
    }catch(e){log('warn',s,'profile',e)}
    return {account_name:name,permissions:Array.isArray(permissionList)?permissionList:String(permissionList||'').split(/[ ,]+/).filter(Boolean)};
  }
  async function auth(q,expected){
    const item=[...pending].find(([,x])=>x.state===q.get('state'));
    if(!item||(expected&&expected!==item[0])||item[1].used)throw Error('OAuth state');
    const [s,x]=item;x.used=true;
    function check(){if(pending.get(s)!==x||Date.now()>x.until||x.client_id!==ids[s]||x.uri!==redirect(s,env).href)throw Error('OAuth cancelled or expired')}
    try{
      check();
      if(q.has('error'))throw providerError({error:q.get('error')},0,s);
      const code=q.get('code');if(!code)throw Error('OAuth code is missing');
      const p={grant_type:'authorization_code',client_id:x.client_id,code,redirect_uri:x.uri};
      if(s!=='da')p.code_verifier=x.verify;
      log('debug',s,'exchange');
      const t=await exchange(s,p);check();
      const meta=await profile(s,t,t.scope||scopes(s,ctx.cfg()));check();
      ctx.save(s,{access_token:t.access_token,refresh_token:t.refresh_token,client:x.client_id,expires:Date.now()+Number(t.expires_in||3600)*1000,...meta});
      log('info',s,'authorized');ctx.connect(s);
      return 'Готово. Вернитесь в Live Stream Control. / Return to Live Stream Control.';
    }finally{if(pending.get(s)===x)pending.delete(s)}
  }
  async function refresh(s,t){
    try{
      const params={grant_type:'refresh_token',client_id:t.client,refresh_token:t.refresh_token};
      if(s==='da')params.scope=(t.permissions?.length?t.permissions:scopes(s,ctx.cfg())).join(' ');
      const n=await exchange(s,params);
      if(ctx.get(s)!==t)throw Error('OAuth cancelled');
      ctx.save(s,{client:t.client,account_name:t.account_name,permissions:t.permissions,access_token:n.access_token,refresh_token:n.refresh_token||t.refresh_token,expires:Date.now()+Number(n.expires_in||3600)*1000});
      log('info',s,'refresh');return n.access_token;
    }catch(e){log('error',s,'refresh',e);throw e}
  }
  async function token(s){
    const t=ctx.get(s);if(!t||t.client!==ids[s])throw Error('OAuth required');
    if(!t.refresh_token||Date.now()+60000<Number(t.expires||0))return t.access_token;
    if(!refreshing.has(t))refreshing.set(t,refresh(s,t).finally(()=>refreshing.delete(t)));
    return refreshing.get(t);
  }
  function info(){
    const out={};
    for(const s of ['tw','yt','da']){
      const t=ctx.get(s);
      out[s]=t&&t.client===ids[s]?{connected:true,name:t.account_name||s,permissions:t.permissions||[],expires:Number(t.expires||0),refresh:!!t.refresh_token}:{connected:false};
      try{out[s].redirect=redirect(s,env).href}catch{out[s].redirect='Invalid Redirect URI'}
    }
    return out;
  }
  const cancel=s=>pending.delete(s);
  return {start,prepare,auth,token,info,cancel,forget:cancel};
}
module.exports={oauth,json,rand};
