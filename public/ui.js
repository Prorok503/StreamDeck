"use strict";
let C,S,tab=0,mode="chat",widget="music",toastTimer,preview,devices=[],current="Mix";
const q=s=>document.querySelector(s),root=q("section"),call=(...args)=>desk.call(...args);const t=s=>s.split("|")[C.lang==="en"?1:0]??s.split("|")[0];
function el(tag,box,txt,cls){let n=document.createElement(tag);if(box)box.append(n);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n}const row=p=>el("div",p,null,"row"),fields=p=>el("div",p,null,"fields"),note=(p,x)=>el("p",p,t(x));
function card(p,title,sub){const box=el("div",p,null,"card"),tr=el("div",box,null,"title");el("h2",tr,t(title));if(sub)note(box,sub);return box}function toast(msg){let b=q("output");b.hidden=false;b.textContent=msg.message||msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>b.hidden=true,4800)}window.onunhandledrejection=e=>toast(e.reason);
function button(p,x,fn,cls){let b=el("button",p,t(x),cls);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){toast(e)}finally{b.disabled=false}};return b}function input(p,x,val="",kind="text",opts){let l=el("label",p,t(x)),i=el(opts?"select":"input",l);if(opts)for(let[k,v]of Object.entries(opts))i.add(new Option(t(v),k));else i.type=kind;i.value=val;return i}
function check(p,x,v,change){let l=el("label",p,null,"check"),i=el("input",l);i.type="checkbox";i.checked=v;l.append(t(x));i.onchange=()=>change(i.checked);return i}
function setting(p,k,label,opts,min,max){let[a,b]=k.split("."),obj=b?C[a]:C,key=b||a,v=obj[key];async function put(x){await call("set",k,x);obj[key]=x;if(a==="theme")theme();if(a==="lang")render()}if(typeof v==="boolean")return check(p,label,v,put);if(opts==="css"){let i=el("textarea",p);i.placeholder=".message { border-radius: 0; }";i.value=v;i.onchange=()=>put(i.value);return i}let number=typeof v==="number",i=input(p,label,v,number?(opts==="range"?"range":"number"):opts||"text",typeof opts==="object"?opts:null);if(min!=null)i.min=min;if(max!=null)i.max=max;i.onchange=()=>{if(!i.checkValidity()||(number&&!i.value)){i.value=obj[key];return}put(number?+i.value:i.value.trim())};return i}
const pages=["Сервисы|Services","Чат|Chat","Виджеты|Widgets","Плагины|Plugins","Общие|General","Технические логи|Technical logs"],types={follow:"Отслеживание|Follow",subscribe:"Подписка|Subscription",gift:"Подарочная подписка|Gift sub",reward:"Награда|Reward",donation:"Донат|Donation",raid:"Рейд|Raid",cheer:"Биты|Bits",like:"Лайк|Like",other:"Другое|Other"};
function theme(){document.documentElement.classList.toggle("light",C.theme==="light"||(C.theme==="system"&&matchMedia("(prefers-color-scheme: light)").matches))}matchMedia("(prefers-color-scheme: light)").onchange=theme;
function states(){for(let k of ["tw","da","yt"]){let b=q("#state"+k);if(b){const s=S.status[k]||"off";b.textContent=t({off:"Отключено|Offline",online:"В сети|Online",connecting:"Подключение…|Connecting…",offline:"Эфир завершён|Stream ended","Video ID":"Укажите ID трансляции|Enter stream ID","No active live chat":"Нет активного чата|No active live chat"}[s]||s);b.className="badge"+(s==="online"?" ok":"")}}}
async function copy(k){await call("copy",k);toast(t("Скопировано|Copied"))}function link(p,id,x){let r=row(p),i=input(r,x,S.base+id);i.readOnly=true;i.onclick=()=>i.select();button(r,"Копировать|Copy",()=>copy(id))}
function analyse(){
 const g=q('#stats');if(!g)return;
 const {messages,analysisStart,stats}=S.view,items=messages.slice(analysisStart);
 g.replaceChildren();let total=0,events=0;
 for(const s of Object.values(stats)){total+=s.chat;events+=s.events}
 const authors=new Set(items.filter(x=>x.type==='chat').map(x=>x.source+':'+x.name));
 for(const [v,k] of [[total,'Сообщения|Messages'],[events,'События|Events'],[authors.size,'Авторы в ленте|Authors in buffer']]){let b=el('div',g);el('div',b,v,'stat');el('small',b,t(k))}
 q('#platforms').textContent=Object.entries(stats).map(([k,v])=>k+' '+v.chat+' / '+v.events).join('     •     ');
 const word=q('#find').value.toLowerCase(),list=q('#log');list.replaceChildren();
 for(const x of items.reverse()){let txt=[new Date(x.at).toLocaleTimeString(),x.source,x.type,x.name,x.text].join(' · ');if(!word||txt.toLowerCase().includes(word))el('div',list,txt)}
}
function general(){
 let b=card(root,"Интерфейс|Interface"),f=fields(b);setting(f,"lang","Язык|Language",{ru:"Русский",en:"English"});setting(f,"theme","Тема|Theme",{system:"Системная|System",dark:"Тёмная|Dark",light:"Светлая|Light"});
 b=card(root,"Локальный сервер|Local server");let r=row(b),port=input(r,"Порт|Port",C.port,"number");button(r,"Применить|Apply",async()=>{if(+port.value!==C.port){S.base=await call("listen",+port.value);C.port=+port.value;render()}},"primary");
 b=card(root,"Хранение данных|Data storage");f=fields(b);setting(f,"logs","Сохранять журнал событий и чата|Save chat and event log");setting(f,"history","Сохранять историю чата|Save chat history");
 r=row(b);button(r,"Папка данных|Data folder",()=>call("data"));button(r,"Сброс браузера|Reset browser",()=>call("clear"));
 logFolder();
 b=card(root,"Live Stream Control "+S.version);setting(b,"update","Проверять при запуске|Check on launch");button(row(b),"Проверить обновления|Check for updates",()=>call("update"))
}
function tabs(obj,active,change){let r=el("div",root,null,"tabs");for(let[k,v]of Object.entries(obj))button(r,v,()=>{change(k);render()},k===active?"on":"")}
function chat(){
 tabs({chat:'Окно стримера|Streamer window',obs:'Чат OBS|OBS chat',stats:'Анализ|Analytics'},mode,k=>mode=k);
 if(mode==='stats'){
  const b=card(root,'Текущий сеанс|Current session');fields(b).id='stats';el('p',b).id='platforms';
  const i=input(b,'Поиск|Search');i.id='find';i.oninput=analyse;
  const r=row(b);button(r,'Сбросить только анализ|Reset analytics only',()=>call('clearAnalytics'));
  button(r,'Очистить анализ и ленты|Clear analytics and feeds',()=>call('clearMessages'),'danger');
  el('div',b,null,'log').id='log';analyse();return;
 }
 if(mode==='chat'){
  const b=card(root,'Модерация Twitch|Twitch moderation');
  setting(b,'moderation','Включить модерацию своего канала|Enable moderation for my channel');
  note(b,'После включения переподключите Twitch в разделе «Сервисы». Кнопки доступны в предпросмотре, но не в OBS.|Reconnect Twitch under Services after enabling. Controls appear in the desktop preview only.');
 }
 stylePanel(mode);
}
function stylePanel(id){
 const b=card(root,'Предпросмотр|Preview');link(b,id,'URL • '+id);
 preview=feed(el('div',b,null,'preview'),id,id==='chat'?(key,action,seconds)=>call('moderate',key,{action,seconds}):null);preview(S.view);
 const f=fields(b),s=(k,...args)=>setting(f,id+'.'+k,...args);
 s('direction','Новые сообщения|Newest at',{bottom:'Снизу|Bottom',top:'Сверху|Top'});s('align','Выравнивание|Alignment',{left:'Слева|Left',center:'По центру|Center',right:'Справа|Right'});
 s('font','Шрифт Windows|Windows font');s('size','Размер, px|Size, px','',9,140);s('life','Скрыть через, с|Hide after, s','',0,3600);s('speed','Анимация, мс|Animation, ms','',0,10000);
 s('bg','Фон сообщения|Message background','color');s('ink','Текст|Text','color');s('opacity','Непрозрачность фона сообщения, %|Message background opacity, %','range',0,100);
 for(const [k,v] of Object.entries({system:'Системные|System',time:'Время|Time',icon:'Платформа|Platform',roles:'Роли|Roles',colors:'Цвет ника|Name colors'}))s(k,v);
 note(b,'CSS');s('css','CSS','css');backgroundPanel(id);
}
function widgets(){
 tabs({music:'Музыка|Music',events:'События|Events',test:'Тест событий|Test events'},widget,k=>widget=k);
 if(widget==='test'){
  const b=card(root,'Тест событий|Test events','Тесты видны в OBS и учитываются в статистике. Действуют фильтры событий.|Tests appear in OBS and count in statistics. Event filters apply.');
  const r=fields(b);for(const [k,x] of Object.entries(types)){const btn=button(r,x,()=>call('demo',k));btn.disabled=!C.filters[k]}
  preview=feed(el('div',b,null,'preview'),'events');preview(S.view);return;
 }
 if(widget==='events'){let b=card(root,'Фильтры OBS|OBS filters'),f=fields(b);for(let[k,x]of Object.entries(types))setting(f,'filters.'+k,x);stylePanel('events');return}music()
}
function volume(b,key){let f=fields(b),opts={"":"Системное|Default"};devices.forEach((v,i)=>{if(v.deviceId)opts[v.deviceId]=v.label||"Audio "+(i+1)});setting(f,key+"Out","Устройство вывода|Output device",opts);setting(f,key+"Vol","Громкость, %|Volume, %","range",0,100)}
function queue(){let b=q("#queue");if(!b)return;b.replaceChildren();if(!C.queue.length)note(b,"Пока нет треков|No tracks yet");C.queue.forEach((v,i)=>{let r=row(b);el("small",r,i?String(i+1):"▶");el("span",r,v.kind,"badge");el("div",r,v.title);if(i)button(r,"↑",()=>call("move",i));button(r,"×",()=>call("remove",i),"danger")})}
function music(){let b=card(root,"Музыкальный плеер|Music player","Очередь YouTube и локальных аудиофайлов.|Queue for YouTube and local audio files.");link(b,"music","OBS • Сейчас играет|OBS • Now playing");link(b,"player","OBS • Плеер со звуком|OBS • Player with audio");let r=row(b);button(r,"▶ Открыть плеер|▶ Open player",()=>call("open","player"),"primary");button(r,"Следующий →|Next →",()=>call("remove",0));volume(b,"music");b=card(root,"Очередь|Queue");r=row(b);let uri=input(r,"YouTube URL / ID"),title=input(r,"Название|Track name");button(r,"+ Добавить|+ Add",async()=>{await call("add",uri.value,title.value);uri.value=title.value=""},"primary");button(row(b),"+ Аудиофайл с ПК|+ Local audio file",()=>call("local"));el("div",b).id="queue";queue();b=card(root,"Плейлисты|Playlists");r=row(b);let n=input(r,"Имя|Name",current);button(r,"Сохранить|Save",async()=>{if(n.value.trim()){current=n.value.trim();C.lists=await call("list",current,"save");render()}});for(let k of Object.keys(C.lists)){let r=row(b);el("div",r,k+" · "+C.lists[k].length);button(r,"Загрузить|Load",()=>call("list",k,"load"));button(r,"×",async()=>{C.lists=await call("list",k,"delete");render()},"danger")}}
function plugins(){let b=card(root,"SoundPad","Глобальные клавиши и триггеры событий.");volume(b,"pad");button(row(b),"+ Добавить звук|+ Add sound",async()=>{let path=await call("file");if(path){C.pads.push({path,trigger:"key",key:"",filter:"all",word:"",role:"moderator",event:"follow"});await call("pads",C.pads);render()}});C.pads.forEach((v,i)=>{let b=card(root,"Pad "+(i+1));el("p",b,v.path);let f=fields(b);let x=input(f,"Триггер|Trigger",v.trigger,"text",{key:"Клавиша|Shortcut",message:"Сообщение|Message",event:"Событие|Event"});x.onchange=()=>{v.trigger=x.value;call("pads",C.pads).then(render)};if(v.trigger==="key")input(f,"Сочетание|Shortcut",v.key);else input(f,"Фильтр|Filter",v.word);let r=row(b);button(r,"▶ Тест|▶ Test",()=>call("play",i));button(r,"Удалить|Delete",()=>{C.pads.splice(i,1);return call("pads",C.pads).then(render)},"danger")})}
function render(){
 preview?.dispose?.();preview=null;liveLog=null;theme();document.documentElement.lang=C.lang;
 for(let p of [q('nav'),q('#bar'),root])p.replaceChildren();
 pages.forEach((x,i)=>button(q('nav'),x,()=>{tab=i;render();q('main').scrollTop=0},i===tab?'on':''));
 el('h1',q('#bar'),t(pages[tab]));
 if(tab!==5){button(q('#bar'),'Тест чата|Test chat',()=>call('demo','chat'));button(q('#bar'),'Очистить сообщения|Clear messages',()=>call('clearMessages'))}
 ;[accounts,chat,widgets,plugins,general,technicalLogs][tab]();
}
async function outputs(){try{devices=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==="audiooutput")}catch{}}const sounds=new Set();async function sound(d){let a=new Audio(d.url);sounds.add(a);a.volume=d.volume/100;try{if(d.out)await a.setSinkId(d.out);await a.play()}catch(e){toast(e)}}
async function init(){
 const early=[];desk.listen(event=>S?receive(event):early.push(event));
 S=await call('init');C=S.cfg;
 for(const event of early)if(['auth','status','notice'].includes(event.type))receive(event);
 render();await outputs();
}
function receive({type,data}){
 if(type==='status'){S.status=data;states()}
 else if(type==='auth'){S.auth=data;if(tab===0)render()}
 else if(type==='notice')toast(data);
 else if(type==='logs')liveLog?.(data);
 else if(type==='sound')sound(data);
 else if(type==='queue'){C.queue=data;queue()}
 else if(type==='view'){
  if(data.type==='init')S.view=data;
  else if(data.type==='item'){
   const v=S.view;v.messages.push(data.e);if(v.messages.length>300)v.messages.shift();
   v.stats=data.stats;v.analysisStart=data.analysisStart;
  }else return;
  analyse();preview?.(data);
 }
}
init();
