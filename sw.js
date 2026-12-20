const CACHE='tiltlab-6247028feb4e', FILES=['./','./index.html','./app.webmanifest','./mark.svg','./mark192.png','./mark512.png'];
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
// Fetch one build-specific HTML file for both entry points. Reject a stale
// or partial response before replacing a working offline installation.
const BUILD='6247028feb4e'
self.oninstall=e=>e.waitUntil((async()=>{
 const url=new URL('index.html',root)
 url.searchParams.set('v',BUILD)
 const page=await fetch(url,{cache:'no-store',integrity:'sha256-ZJooZuMvuqPuBmZ+jPAslkHS2G0w+5ypVQdWsi+NIks='})
 if(!page.ok)throw Error('Editor unavailable')
 const c=await caches.open(CACHE)
 await c.addAll(FILES.slice(2).map(p=>new Request(new URL(p,root),{cache:'reload'})))
 await c.put(new URL('index.html',root),page)
 await self.skipWaiting()
})())
self.onmessage=e=>{
 if(e.data==='tiltlab-build')e.ports[0]?.postMessage({build:BUILD,version:'2.11.1'})
}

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
 if(url.origin!==new URL(root).origin)return
 const index=new URL('index.html',root)
 if(url.pathname===index.pathname||url.pathname===new URL(root).pathname){
  // Versioned direct links can bypass an older worker during rollout.
  const v=url.searchParams.get('v')
  if(v&&v!==BUILD){
   e.respondWith(fetch(e.request,{cache:'no-store'}).catch(async()=>await (await caches.open(CACHE)).match(index)||Response.error()))
   return
  }
  url.href=index.href
 }
 const file=FILES.find(p=>new URL(p,root).href===url.href);
 if(file)e.respondWith(caches.open(CACHE).then(c=>c.match(file)).then(r=>r||fetch(e.request)))
};
