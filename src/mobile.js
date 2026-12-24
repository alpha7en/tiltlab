// Leave every open edit intact, including when another tab installs an update.
async function registerEditor(){
 const sw=navigator.serviceWorker,local=document.documentElement.dataset.build
 const banner=$('releaseNotice'),jump=$('releaseLink')
 let dismissed='',last=Date.now()
 function dest(build){
  const u=new URL('index.html',location.href),q=new URL(location.href).searchParams
  for(const k of ['example','guide','case','variant','zones','workspace','experiment','grid'])if(q.has(k))u.searchParams.set(k,q.get(k))
  u.searchParams.set('v',build)
  return u.href
 }
 function compare(){
  const controller=sw.controller
  if(!controller)return
  const channel=new MessageChannel()
  const timer=setTimeout(()=>channel.port1.close(),5000)
  channel.port1.onmessage=e=>{
   clearTimeout(timer);channel.port1.close()
   const {build,version}=e.data||{}
   if(sw.controller!==controller||!/^[a-f0-9]{12}$/.test(build))return
   banner.hidden=build===local||build===dismissed
   if(!banner.hidden){
    $('releaseTitle').textContent='Готова версия '+version
    jump.href=dest(build)
    jump.onclick=()=>{jump.href=dest(build)}
    $('releaseLater').onclick=()=>{dismissed=build;banner.hidden=true}
   }
  }
  controller.postMessage('tiltlab-build',[channel.port2])
 }
 sw.addEventListener('controllerchange',compare)
 const reg=await sw.register('./sw.js',{updateViaCache:'none'})
 function check(){
  if(document.hidden||!navigator.onLine||Date.now()-last<120000)return
  last=Date.now()
  reg.update().catch(()=>{})
 }
 document.addEventListener('visibilitychange',check)
 window.addEventListener('online',check)
 window.addEventListener('pageshow',compare)
 setInterval(check,600000)
 await sw.ready
 compare()
}
async function startMobile(){
 $('workbench').hidden=true;$('intro').hidden=false;$('strip').hidden=true;
 $('choose').onclick=()=>$('photo').click();
 let installEvent;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});
 $('install').onclick=async()=>{if(!installEvent)return;await installEvent.prompt();installEvent=null;$('install').hidden=true};
 const out=$('installInfo');
 if('serviceWorker' in navigator&&isSecureContext){
  try{
   await registerEditor()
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
