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
      if(s==='da'&&!a.permissions?.includes('oauth-donation-subscribe'))note(b,'Для подписки на новые донаты переподключите аккаунт.|Reconnect to enable realtime donations.');
    }
    const line=row(b);el('span',line,t(s==='da'?'Донаты|Donations':'Чат|Chat'));el('span',line,null,'badge').id='state'+s;
    if(s==='yt')setting(b,'video','Ссылка или ID активной трансляции|Active stream URL or ID');
    const details=el('details',b);el('summary',details,t('Настройки OAuth|OAuth configuration'));
    input(details,'Client ID',C[s]).readOnly=true;
    let secret;
    if(s==='yt'||s==='da'){
      secret=input(details,'Client Secret (на один вход)|Client Secret (one sign-in)','', 'password');
      secret.autocomplete='off';
      note(details,'Пустое поле — использовать значение по умолчанию. Для обновления токена секрет текущего входа остаётся в памяти до отключения аккаунта или выхода из приложения. После перезапуска используется значение по умолчанию.|Leave blank to use the default. The sign-in secret stays in memory for token refresh until you disconnect or quit the app. After restart, refresh uses the default.');
      const box=el('details',details);
      el('summary',box,t(a.hasLocalDefault?'По умолчанию: сохранено в Windows|Default: saved in Windows':'Настроить значение по умолчанию|Configure default'));
      if(!a.pending){
        note(box,'Только для текущего пользователя Windows и этого Client ID. Имеет приоритет над тестовой сборкой и переменной окружения. Сохранение не запускает вход.|Only for this Windows user and Client ID. Overrides the private build and environment variable. Saving does not sign in.');
        const field=input(box,'Новый секрет по умолчанию|New default secret','','password');
        field.autocomplete='off';
        button(box,'Сохранить в Windows|Save in Windows',()=>{
          const value=field.value.trim();field.value='';
          if(!value)throw Error(t('Введите новое значение|Enter a new value'));
          return call('oauth:setDefault',s,value);
        });
        if(a.hasLocalDefault)button(box,'Удалить локальное значение|Clear local default',()=>call('oauth:clearDefault',s));
      }else note(box,'Сначала завершите вход.|Finish sign-in first.');
    }
    input(details,'Redirect URI',a.redirect).readOnly=true;
    const r=row(b);
    button(r,a.pending?'Начать заново|Retry':a.connected?'Переподключить|Reconnect':'Подключить|Connect',()=>{
      const once=secret?.value.trim()||'';
      if(secret)secret.value='';
      return call('connect',s,once);
    },'primary');
    if(a.pending)button(r,'Отменить вход|Cancel sign-in',()=>call('cancel',s));
    if(a.connected){button(r,'Обновить соединение|Restart service',()=>call('resume',s));button(r,'Отключить|Disconnect',()=>call('stop',s,true),'danger')}
  }
  states();
}
