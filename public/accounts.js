'use strict';
function accounts(){
  card(root,'Аккаунты и доступ|Accounts & access','Вход откроется в браузере. Если вы закрыли вкладку, отмените вход или начните заново. Сохранённый аккаунт останется до успешной замены.|Sign in with your browser. If the tab is closed, cancel or retry. The saved account stays until replaced.');
  for(const [s,name] of [['tw','Twitch'],['yt','YouTube Live'],['da','DonationAlerts']]){
    const b=card(root,name),a=S.auth[s]||{};b.classList.add('account');
    const badge=el('span',b.firstChild,t(a.pending?'Авторизация…|Signing in…':a.connected?'Аккаунт подключён|Account connected':'Нет входа|Signed out'),'badge'+(a.connected&&!a.pending?' ok':''));badge.id='auth-'+s;
    if(a.connected){
      el('strong',b,a.name||name);
      el('small',b,t('Разрешения: |Permissions: ')+(a.permissions?.join(', ')||'—'));
      if(a.refresh)note(b,'Автоматическое обновление токена|Automatic token refresh');
    }
    const line=row(b);el('span',line,t(s==='da'?'Донаты|Donations':'Чат|Chat'));el('span',line,null,'badge').id='state'+s;
    if(s==='yt')setting(b,'video','Ссылка или ID активной трансляции|Active stream URL or ID');
    if(a.configuration)el('p',b,a.configuration,'danger');
    const details=el('details',b);el('summary',details,t('Настройки OAuth|OAuth configuration'));
    input(details,'Client ID',C[s]).readOnly=true;
    let secret;
    if(s==='yt'||s==='da'){
      secret=input(details,'Client Secret (только для теста)|Client Secret (test only)','', 'password');
      secret.autocomplete='off';
      note(details,'Секрет используется только в памяти текущего входа и не сохраняется в settings.json. Для публичного релиза нужен защищённый backend.|The secret is kept only in memory for this sign-in and is not saved to settings.json. A protected backend is required for public release.');
    }
    input(details,'Redirect URI',a.redirect).readOnly=true;
    const r=row(b);
    button(r,a.pending?'Начать заново|Retry':a.connected?'Переподключить|Reconnect':'Подключить|Connect',()=>call('connect',s,secret?.value?.trim()||''),'primary');
    if(a.pending)button(r,'Отменить вход|Cancel sign-in',()=>call('cancel',s));
    if(a.connected){button(r,'Обновить соединение|Restart service',()=>call('resume',s));button(r,'Отключить|Disconnect',()=>call('stop',s,true),'danger')}
  }
  states();
}
