// Run in a disposable worker. The only JavaScript here is shipped in the HTML.
// Additional files are validated binary weights, never evaluated.
self.onmessage=async({data:m})=>{
 let phase='Пакет модели'
 try{
  const say=t=>{phase=t;self.postMessage({phase:t})}
  const bytes=b64=>{const v=atob(b64),a=new Uint8Array(v.length);for(let i=0;i<v.length;i++)a[i]=v.charCodeAt(i);return a}
  const resource=(u,type)=>URL.createObjectURL(new Blob([u],{type}))
  const bin=async id=>{
   const [size,digest]=m.files[id]
   let data
   say('Чтение '+id+' · '+(size/1e6).toFixed(1)+' МБ')
   if(m.local[id])data=new Uint8Array(await m.local[id].arrayBuffer())
   else if(m.packed[id])data=bytes(m.packed[id])
   else{
    const url=new URL('ai/'+id,m.base).href;
    let store=null,hit=null;
    try{store=await caches.open(m.cache);hit=await store.match(url)}catch{}
    const response=hit||await fetch(url,{credentials:'omit',cache:'no-store'});
    if(!response.ok)throw Error('HTTP '+response.status+' · '+id)
    data=new Uint8Array(size);
    let offset=0,last=-1;
    if(response.body){
     const reader=response.body.getReader()
     while(true){
      const {done,value}=await reader.read();if(done)break;
      if(offset+value.length>size){await reader.cancel();if(hit)await store.delete(url);throw Error('Неверный размер файла')}
      data.set(value,offset);offset+=value.length;
      const percent=Math.floor(100*offset/size)
      if(percent!==last){last=percent; say((hit?'Из кэша':'Загрузка')+' · '+id+' · '+percent+'% из '+(size/1e6).toFixed(1)+' МБ')}
     }
    }else{data=new Uint8Array(await response.arrayBuffer());offset=data.length}
    if(offset!==size){if(hit)await store.delete(url);throw Error('Неполный файл. Повтори загрузку.')}
    if(!self.crypto?.subtle)throw Error('Для проверки модели нужен HTTPS')
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
    if(hash!==digest){if(hit)await store.delete(url);throw Error('Контрольная сумма отличается. Повтори загрузку.')}
    if(!hit){
     try{await store.put(url,new Response(data,{headers:{'Content-Type':'application/octet-stream'}}))}
     catch{if(m.saveOnly)throw Error('Не удалось сохранить модель. Проверь место и разрешения сайта.')}
    }
    return data
   }
   if(data.length!==size)throw Error('Неверный размер файла')
   if(self.crypto?.subtle){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
    if(hash!==digest)throw Error('Контрольная сумма отличается')
   }
   return data
  }
  if(typeof WebAssembly!=='object')throw Error('WebAssembly недоступен')
  if(m.saveOnly){
   for(const file of ['runtime.bin',...(m.id==='v3'?['v3.bin','v3-weights.bin']:[m.id==='v4'?'v2-fp.bin':'v2-q.bin'])])await bin(file)
   self.postMessage({saved:true});return
  }
  const wasm=await bin('runtime.bin')
  const model=await bin(m.id==='v3'?'v3.bin':m.id==='v4'?'v2-fp.bin':'v2-q.bin')
  const options={executionProviders:['wasm']}
  if(m.id==='v3')options.externalData=[{path:'model.onnx_data',data:await bin('v3-weights.bin')}]
  say('Запуск ONNX Runtime')
  const ort=await import(resource(bytes(m.runtime),'text/javascript'))
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false
  ort.env.wasm.wasmPaths={mjs:resource(bytes(m.module),'text/javascript'),wasm:resource(wasm,'application/wasm')}
  const session=await ort.InferenceSession.create(model,options)
  say('Расчёт на устройстве · '+m.limit+' px')
  const start=performance.now()
  const out=await inferDepth(ort,session,m.pic,m.limit,m.id==='v3')
  out.ms=performance.now()-start
  self.postMessage({out},[out.data.buffer])
 }catch(e){self.postMessage({error:phase+' · '+String(e?.message||e).slice(0,300)})}
}
