async function startMobile(){
 $('workbench').hidden=true;$('intro').hidden=false;$('strip').hidden=true;
 $('choose').onclick=()=>$('photo').click();
 let installEvent;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});
 $('install').onclick=async()=>{if(!installEvent)return;await installEvent.prompt();installEvent=null;$('install').hidden=true};
 const out=$('installInfo');
 if('serviceWorker' in navigator&&isSecureContext){
  try{
   await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;
   if(img)checkModels();out.textContent='Редактор сохранён. Для работы ИИ без сети открой кадр и сохрани нужную модель.';
  }catch{out.textContent='Автономное хранение недоступно. Проверь HTTPS и разрешения браузера.'}
 }else out.textContent='Для установки нужен HTTPS. Можно открыть снимок в браузере.';
 const params=new URL(location.href).searchParams,id=params.get('incoming');
 if(params.has('rejected')){history.replaceState(null,'','./');notify('Не удалось принять фото. Открой один файл до 100 МБ.')}
 if('caches' in window)try{
  const inbox=await caches.open('tiltlab-incoming-v1');
  for(const k of await inbox.keys()){
   const item=await inbox.match(k);
   if(!item||Date.now()-Number(item.headers.get('X-Time'))>180000)await inbox.delete(k)
  }
 }catch{}
 if(id&&/^[a-f0-9-]{36}$/.test(id)){
  history.replaceState(null,'','./');
  try{
   const store=await caches.open('tiltlab-incoming-v1');
   const path='./pending/'+id,ret=await store.match(path);
   if(!ret||Date.now()-Number(ret.headers.get('X-Time'))>180000)throw Error('Снимок истёк');
   const file=new File([await ret.blob()],decodeURIComponent(ret.headers.get('X-Name')),{type:ret.headers.get('content-type')});
   await store.delete(path);await openImage(file)
  }catch{notify('Не удалось получить снимок из галереи. Выбери файл.')}
 }
}
