'use strict';
function backendSettings(){
  const b=card(root,'Локальный backend|Local backend','Для YouTube и DonationAlerts запустите backend на этом компьютере. Twitch подключается напрямую.|Run the backend on this computer for YouTube and DonationAlerts. Twitch connects directly.');
  const f=fields(b),url=input(f,'Адрес backend|Backend URL',S.backend.url||'http://127.0.0.1:17900','url');
  const token=input(f,'Токен backend · LSC_BACKEND_TOKEN|Backend token · LSC_BACKEND_TOKEN','','password');
  token.autocomplete='off';
  const hint=note(b,'');
  const actions=row(b),status=note(b,'');
  status.setAttribute('role','status');
  let busy=false;
  function update(){
    hint.textContent=t(S.backend.tokenSet?'Токен сохранён. Для смены адреса введите токен заново.|Token saved. Re-enter it to change the URL.':'Нужен токен backend, а не Client Secret. Допустимо 32–4096 символов: A–Z, a–z, 0–9 и . _ ~ -|Enter the backend token, not a Client Secret. Use 32–4096 characters: A–Z, a–z, 0–9 and . _ ~ -');
    remove.hidden=!S.backend.tokenSet;
  }
  async function run(mode){
    if(busy)return;
    if(mode==='clear'&&!confirm(t('Удалить токен с этого компьютера? Обновление доступа потребует нового токена.|Remove the token from this computer? Refreshing access will require a token.')))return;
    busy=true;
    const controls=[url,token,save,checkConnection,remove];
    for(const n of controls)n.disabled=true;
    const value=token.value.trim();token.value='';
    let checking=false;
    try{
      if(mode==='check'){
        if(value||url.value.trim()!==S.backend.url||!S.backend.tokenSet){
          status.textContent=t('Сначала сохраните адрес и токен. Если вводили токен, введите его повторно.|Save the address and token first. Re-enter any unsaved token.');return;
        }
      }else{
        const args=mode==='clear'?{url:S.backend.url,clear:true}:{url:url.value.trim(),token:value};
        S.backend=await call('backend:set',args);
        url.value=C.backendUrl=S.backend.url;
        update();
        if(mode==='clear'){status.textContent=t('Токен удалён.|Token removed.');return}
      }
      checking=true;
      status.textContent=t('Проверка соединения…|Checking connection…');
      const result=await call('backend:health');
      status.textContent=t('Сервер доступен. Проверены /health и /api/config.|Server reachable. Checked /health and /api/config.')+' '+result.bind+':'+result.port;
    }catch(e){
      const message=String(e?.message||'');
      if(!checking)status.textContent=t(/Backend URL/.test(message)?'Укажите http://127.0.0.1 и порт от 1024 до 65535.|Use http://127.0.0.1 and port 1024–65535.':/Backend token/.test(message)?'Проверьте формат и повторно введите токен.|Check the format and re-enter the token.':'Не удалось сохранить настройки. Проверьте хранилище Windows.|Cannot save settings. Check Windows storage.');
      else status.textContent=t(/HTTP 401/.test(message)?'Сервер отклонил токен. Сверьте LSC_BACKEND_TOKEN.|Token rejected. Check LSC_BACKEND_TOKEN.':'Проверка не пройдена. Проверьте запуск backend, адрес и токен.|Check failed. Verify the running backend, URL and token.');
    }finally{busy=false;for(const n of controls)n.disabled=false}
  }
  const save=button(actions,'Сохранить и проверить|Save and check',()=>run('save'),'primary');
  const checkConnection=button(actions,'Проверить соединение|Check connection',()=>run('check'));
  const remove=button(actions,'Удалить токен|Remove token',()=>run('clear'),'danger');
  url.oninput=token.oninput=()=>{status.textContent='';checkConnection.disabled=!!token.value||url.value.trim()!==S.backend.url};
  update();
}
function accounts(){
  backendSettings();
  for(const [s,name] of [['tw','Twitch'],['yt','YouTube Live'],['da','DonationAlerts']]){
    const b=card(root,name),a=S.auth[s]||{};b.classList.add('account');
    const badge=el('span',b.firstChild,t(a.pending?'Авторизация…|Signing in…':a.connected?'Аккаунт подключён|Account connected':'Нет входа|Signed out'),'badge'+(a.connected&&!a.pending?' ok':''));badge.id='auth-'+s;
    if(a.connected){
      el('strong',b,a.name||name);
      el('small',b,t('Разрешения: |Permissions: ')+(a.permissions?.join(', ')||'—'));
      if(a.refresh)note(b,'Автоматическое обновление токена|Automatic token refresh');
      if(s==='da'&&!a.permissions?.includes('oauth-donation-subscribe'))note(b,'Для подписки на новые донаты переподключите аккаунт.|Reconnect to enable realtime donations.');
    }
    const line=row(b);el('span',line,t(s==='da'?'Донаты|Donations':'Чат|Chat'));el('span',line,null,'badge').id='state'+s;
    if(s==='yt')setting(b,'video','Ссылка или ID активной трансляции|Active stream URL or ID');
    const details=el('details',b);el('summary',details,t('Настройки OAuth|OAuth configuration'));
    input(details,'Client ID',C[s]).readOnly=true;
    input(details,'Redirect URI',a.redirect).readOnly=true;
    const r=row(b);
    button(r,a.pending?'Начать заново|Retry':a.connected?'Переподключить|Reconnect':'Подключить|Connect',()=>{
      if(s!=='tw'&&!S.backend.tokenSet)throw Error(t('Сначала настройте локальный backend.|Configure the local backend first.'));
      return call('connect',s);
    },'primary');
    if(a.pending)button(r,'Отменить вход|Cancel sign-in',()=>call('cancel',s));
    if(a.connected){button(r,'Обновить соединение|Restart service',()=>call('resume',s));button(r,'Отключить|Disconnect',()=>call('stop',s,true),'danger')}
  }
  states();
}
