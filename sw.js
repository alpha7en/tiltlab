const CACHE='tiltlab-c6ea12bcd506', FILES=['./','./index.html','./app.webmanifest','./mark.svg','./mark192.png','./mark512.png'];
const MODEL_CACHE='tiltlab-models-95a238f349b749f7'
async function migrateModels(){
 const next=await caches.open(MODEL_CACHE)
 const candidates=(await caches.keys()).filter(k=>/^tiltlab-[a-f0-9]{12}$/.test(k)&&k!==CACHE).reverse()
 const files={"runtime.bin": 11210254, "v2-fp.bin": 99060839, "v2-q.bin": 27258801, "v3-weights.bin": 104702464, "v3.bin": 640691}
 for(const k of candidates){
  const old=await caches.open(k)
  // A different repository on the same github.io origin may have its own installation.
  if(!await old.match(new URL('index.html',root).href))continue
  for(const [name,size] of Object.entries(files)){
   const url=new URL('ai/'+name,root).href
   if(await next.match(url))continue
   const r=await old.match(url)
   if(!r?.ok)continue
   const bytes=await r.blob()
   if(bytes.size===size)await next.put(url,new Response(bytes))
  }
  await caches.delete(k)
 }
}
const root=self.registration.scope, INBOX='tiltlab-incoming-v1';
self.oninstall=e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
async function prune(){
 const c=await caches.open(INBOX);
 for(const k of await c.keys()){
  const f=await c.match(k);if(!f||Date.now()-Number(f.headers.get('X-Time'))>180000)await c.delete(k)
 }
}
self.onactivate=e=>e.waitUntil((async()=>{
 await migrateModels().catch(()=>{})
 await prune().catch(()=>{})
 await self.clients.claim()
})())
async function accept(request){
 try{
  const form=await request.formData(),f=form.get('photo');
  if(!f||!f.name||f.size>104857600||!f.size)throw Error();
  await prune();
  const id=crypto.randomUUID(),c=await caches.open(INBOX);
  await c.put(new URL('pending/'+id,root),new Response(f,{headers:{'Content-Type':f.type||'application/octet-stream','X-Name':encodeURIComponent(f.name.slice(0,180)),'X-Time':String(Date.now())}}));
  return Response.redirect(new URL('?incoming='+id,root),303)
 }catch{return Response.redirect(new URL('?rejected=1',root),303)}
}
self.onfetch=e=>{
 const url=new URL(e.request.url);
 if(e.request.method==='POST'&&url.href===new URL('receive',root).href){
  e.respondWith(accept(e.request));return
 }
 if(e.request.method!=='GET')return;
 if(url.pathname===new URL(root).pathname&&url.origin===new URL(root).origin)url.search='';
 const file=FILES.find(p=>new URL(p,root).href===url.href);
 if(file)e.respondWith(caches.open(CACHE).then(c=>c.match(file)).then(r=>r||fetch(e.request)))
};
