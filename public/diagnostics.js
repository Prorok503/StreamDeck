"use strict";
var liveLog=null;
function logFolder(){
  const b=card(root,"Технический журнал|Technical journal","Папка и журнал ошибок приложения.|Application error log and folder.");
  const path=el("code",b,S.logDir||"—");
  const r=row(b);
  button(r,"Выбрать папку|Choose folder",async()=>{const p=await call("logs:folder");if(p)render()});
  button(r,"Сбросить по умолчанию|Reset default",async()=>{const p=await call("logs:reset");if(p)render()});
  button(r,"Открыть папку|Open folder",()=>call("logs:open"));
  return b;
}
function technicalLogs(){
  const b=card(root,"Технические логи|Technical logs","Диагностические записи OAuth, подключений и ошибок приложения. Секреты, токены и коды авторизации не записываются.|OAuth, connection and application diagnostics. Secrets, tokens and authorization codes are never written.");
  const f=fields(b),level=input(f,"Уровень|Level","all","text",{all:"Все|All",debug:"Debug",info:"Info",warn:"Warn",error:"Error"}),search=input(f,"Поиск|Search");
  const list=el("div",b,null,"log");
  function format(x){return [x.at,x.level,x.module,x.stage,x.status?"HTTP "+x.status:"",x.reason||""].filter(Boolean).join(" · ")}
  async function refresh(){const rows=await call("logs:list"),word=search.value.toLowerCase(),lev=level.value;list.replaceChildren();for(const x of rows){const text=format(x);if((lev==="all"||x.level===lev)&&(!word||text.toLowerCase().includes(word)))el("div",list,text)}}
  level.onchange=refresh;search.oninput=refresh;
  const r=row(b);button(r,"Обновить|Refresh",refresh);button(r,"Очистить|Clear",async()=>{await call("logs:clear");await refresh()},"danger");button(r,"Копировать всё|Copy all",async()=>{const rows=await call("logs:list");await call("logs:copy",rows.map(x=>x.id))});button(r,"Открыть папку|Open folder",()=>call("logs:open"));
  liveLog=entry=>{if(entry?.cleared)list.replaceChildren();else if(entry)refresh()};
  refresh();return b;
}
