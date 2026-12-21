self.onmessage=({data:m})=>{
 try {
   if(m.type==='street'){const v=streetStudy(m.key,m.value);self.postMessage(v,[v.out.buffer]);return}
   if(m.type==='city'){self.postMessage(cityPreviews(m.map,m.pic,m.state,m.anchor));return}
   if(m.type==='complete')self.postMessage(completeDepth(m.sgm,m.net,m.factory,m.strict));else if(m.type==='dense')self.postMessage(denseOppo(m.pair,m.T,m.base));else if(m.type==='rectified')self.postMessage(rectifiedMap(m.a,m.b,m.w,m.h));else if(m.type==='scan'){
     const blocks=directory(m.bytes);
     const entries=Object.entries(blocks||{}).map(([name,d])=>({name,bytes:d.length,offset:d.byteOffset-m.bytes.byteOffset}));
     let status=!blocks?'Нет известного каталога OPPO':blocks['front.depth']?'Найдена глубина фронтальной камеры':'Нет известного блока глубины';
     let geometry=null;
     if(blocks?.['rear.depth']){
       try {
         const {map,meta}=readPortrait(m.bytes);
         const bins=new Uint32Array(256);
         for (const x of map.data)bins[x]++;
         geometry={scale:map.ordinal?'ordinal':'relative',focus:map.focus,width:map.w,height:map.h,levels:map.levels,exp:map.exp,histogram:Array.from(bins),source:meta};
         status='Карта '+map.w+' × '+map.h+' · '+map.levels+' ур. · JPEG';
       }catch(e){status='Есть rear.depth · '+e.message}
     }
     const mode=blocks?.['capture.mode'];self.postMessage({status,entries,geometry,mode:mode&&new TextDecoder().decode(mode.subarray(0,64)).replace(/\x00+$/,'')})
   } else if(m.type==='stereo'){self.postMessage(stereo(m.pair,m.map,m.pic))} else if(m.type==='stack'){self.postMessage(stack(m.frames,m.pic))} else if(m.type==='inspect'){
     const result=readPortrait(m.bytes);
     self.postMessage({result},result?[result.jpg.buffer,result.map.data.buffer]:[]);
   } else {
     const out=render(m.src,m.w,m.h,m.map,m.state,m.exporting?n=>self.postMessage({progress:n}):undefined);
     self.postMessage({out},[out.buffer]);
   }
 } catch(err){self.postMessage({error:err.message})}
};
