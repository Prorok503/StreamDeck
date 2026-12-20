# Backend integration

StreamDeck может использовать локальный `Live-Stream-Control-Backend` как OAuth broker для YouTube и DonationAlerts. Client Secret не передаётся из renderer и не записывается в StreamDeck; backend получает его только из переменной окружения `YOUTUBE_CLIENT_SECRET` или `DONATIONALERTS_CLIENT_SECRET` и передаёт провайдеру во время token exchange.

Для backend задайте:

```powershell
$env:LSC_BACKEND_TOKEN = 'случайный токен длиной не менее 32 символов'
$env:YOUTUBE_CLIENT_SECRET = '...'
$env:DONATIONALERTS_CLIENT_SECRET = '...'
$env:BIND = '127.0.0.1'
$env:PORT = '17900'
node server.js
```

В StreamDeck сохраните URL backend и тот же `LSC_BACKEND_TOKEN` в настройках локального backend. Для OAuth broker разрешён только loopback backend с токеном; запросы с Origin блокируются, а секреты не возвращаются API, UI, логам или `state.json`.

Секреты должны задаваться только во время запуска backend и никогда не коммититься в Git. При публикации этой ветки секреты уже были переданы в чат и должны быть отозваны и заменены владельцем.
