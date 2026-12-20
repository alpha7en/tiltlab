const CACHE='tiltlab-59d791b056a6', FILES=['./','./index.html','./app.webmanifest','./mark.svg','./mark192.png','./mark512.png','./ai/runtime.bin','./ai/v2-q.bin'];
const root=self.registration.scope, INBOX='tiltlab-incoming-v1';
self.oninstall=e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
async function prune(){
 const c=await caches.open(INBOX);
 for(const k of await c.keys()){
  const f=await c.match(k);if(!f||Date.now()-Number(f.headers.get('X-Time'))>180000)await c.delete(k)
 }
}
self.onactivate=e=>e.waitUntil(Promise.all([prune(),self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>/^tiltlab-[a-f0-9]{12}$/.test(k)&&k!==CACHE).map(k=>caches.delete(k))))]));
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
 const archive=['./ai/v2-fp.bin','./ai/v3.bin','./ai/v3-weights.bin'].find(k=>new URL(k,root).href===url.href)
 if(archive){
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),r=await c.match(archive)
    if(r)return r
    const t=await fetch(e.request)
    if(t.ok){try{await c.put(archive,t.clone())}catch{}}
    return t
  })());return
 }
 const file=FILES.find(p=>new URL(p,root).href===url.href);
 if(file)e.respondWith(caches.open(CACHE).then(c=>c.match(file)).then(r=>r||fetch(e.request)))
};
