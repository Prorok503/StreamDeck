'use strict';
const ids=Object.freeze({
  tw:process.env.TWITCH_CLIENT_ID||'ji7v84v5wyc4748jvn30s87xmvmsdk',
  yt:process.env.YOUTUBE_CLIENT_ID||'609815920120-6k3t4nir5s1v3746v2rlcu8tlh6rugaa.apps.googleusercontent.com',
  da:process.env.DONATIONALERTS_CLIENT_ID||'24376'
});
const providers={tw:['https://id.twitch.tv/oauth2/authorize','https://id.twitch.tv/oauth2/token'],yt:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token'],da:['https://www.donationalerts.com/oauth/authorize','https://www.donationalerts.com/oauth/token']};
const moderationScopes=['moderator:manage:chat_messages','moderator:manage:banned_users'];
function scopes(s,c){
  if(s==='yt')return ['https://www.googleapis.com/auth/youtube.readonly'];
  if(s==='da')return ['oauth-user-show','oauth-donation-index','oauth-donation-subscribe'];
  if(s!=='tw')throw Error('Platform');
  return ['user:read:chat',...(c.moderation?moderationScopes:[]),c.follows&&'moderator:read:followers',c.subs&&'channel:read:subscriptions',c.bits&&'bits:read',c.manage?'channel:manage:redemptions':c.rewards&&'channel:read:redemptions'].filter(Boolean);
}
function credentials(s,env=process.env,override='',getDefault=()=>'',backendDefault=()=> ''){
  if(s==='tw')return {};
  const key=s==='da'?'DONATIONALERTS_CLIENT_SECRET':'YOUTUBE_CLIENT_SECRET';
  const secret=String(override||'').trim() || getDefault(s) || backendDefault(s) || String(env[key]||'').trim();
  if(!secret && (s==='da'||env.YOUTUBE_CLIENT_TYPE!=='desktop'))throw Object.assign(Error('Укажите Client Secret в настройках OAuth / Enter Client Secret in OAuth settings'),{reason:'missing_client_secret'});
  return secret?{client_secret:secret}:{};
}
module.exports={ids,providers,scopes,credentials,moderationScopes};
