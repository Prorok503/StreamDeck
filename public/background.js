'use strict';
// Store a bounded copy, not the user's file name or local path.
async function localBackground(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)
    throw Error(t('Выберите PNG, JPEG или WebP до 8 МБ|Choose PNG, JPEG or WebP up to 8 MB'));
  const img=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,1920/img.width,1080/img.height);
    for(let attempt=0;attempt<5;attempt++,scale*=0.7){
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const src=canvas.toDataURL('image/webp',0.83);
      if(src.length<=220000&&validBackground(src))return src;
    }
    throw Error(t('Уменьшите разрешение картинки|Reduce the image resolution'));
  }finally{img.close()}
}
function backgroundPanel(id){
  const b=card(root,'Фон окна|Window background'),f=fields(b);
  const s=(k,...args)=>setting(f,id+'.'+k,...args);
  s('pageColor','Цвет окна|Window color','color');
  s('pageOpacity','Непрозрачность цвета, %|Color opacity, %','range',0,100);
  s('imageSize','Масштаб картинки|Image fit',{cover:'Заполнить|Cover',contain:'Вписать|Contain'});
  s('imagePosition','Положение|Position',{center:'Центр|Center',top:'Сверху|Top',bottom:'Снизу|Bottom',left:'Слева|Left',right:'Справа|Right'});
  s('imageOpacity','Непрозрачность картинки, %|Image opacity, %','range',0,100);
  const file=input(f,'С компьютера: PNG, JPEG, WebP до 8 МБ|Local PNG, JPEG, WebP up to 8 MB','','file');
  file.accept='image/png,image/jpeg,image/webp';
  const address=input(f,'Ссылка на картинку (HTTPS)|Image URL (HTTPS)','','url');
  const state=el('small',b),r=row(b);
  function show(){
    const src=C[id].image;
    address.value=src.startsWith('https://')?src:'';
    state.textContent=t(!src?'Без картинки|No image':address.value?'Картинка по ссылке|Remote image':'Локальная картинка|Local image');
  }
  async function save(src){await call('set',id+'.image',src);C[id].image=src;show()}
  show();
  file.onchange=async()=>{
    const selected=file.files[0];if(!selected)return;file.value='';
    try{await save(await localBackground(selected))}catch(err){toast(err)}
  };
  button(r,'Применить ссылку|Apply URL',async()=>{
    const src=address.value.trim();
    if(!src.startsWith('https://')||!validBackground(src))throw Error(t('Ссылка не поддерживается. Выберите файл.|Unsupported URL. Choose a file instead.'));
    const image=new Image();image.referrerPolicy='no-referrer';image.src=src;
    await image.decode();await save(src);
  });
  button(r,'Убрать картинку|Remove image',()=>save(''),'danger');
  note(b,'Ссылки: cdn.7tv.app, cdn.betterttv.net, cdn.frankerfacez.com. Для других сайтов выберите файл. Копия картинки доступна по ссылке виджета.|URLs: cdn.7tv.app, cdn.betterttv.net, cdn.frankerfacez.com. For other sites choose a file. The widget URL gives access to the image.');
}
