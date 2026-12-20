// Same input, resampling and inference for the in-editor worker and the bench.
function netShape(w,h,limit){
 const fit=v=>Math.max(56,14*Math.round(v*limit/(14*Math.max(w,h))));
 return [fit(w),fit(h)]
}
function bilinear(src,w,h,W,H,channels=1,step=1){
 const data=new Float32Array(W*H*channels)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=Math.min(w-1,Math.max(0,(x+.5)*w/W-.5)),v=Math.min(h-1,Math.max(0,(y+.5)*h/H-.5))
  const i=u|0,j=v|0,a=u-i,b=v-j,l=Math.min(i+1,w-1),r=Math.min(j+1,h-1)
  for(let c=0;c<channels;c++)data[c*W*H+y*W+x]=
    (1-b)*((1-a)*src[(j*w+i)*step+c]+a*src[(j*w+l)*step+c])+b*((1-a)*src[(r*w+i)*step+c]+a*src[(r*w+l)*step+c])
 }
 return data
}
async function inferDepth(ort,session,pic,limit,v3=false){
 const [W,H]=netShape(pic.width,pic.height,limit)
 const a=bilinear(pic.data,pic.width,pic.height,W,H,3,4)
 for(let c=0;c<3;c++){
  let mean=[.485,.456,.406][c],std=[.229,.224,.225][c]
  for(let i=c*W*H;i<(c+1)*W*H;i++)a[i]=(a[i]/255-mean)/std
 }
 const dims=v3?[1,1,3,H,W]:[1,3,H,W]
 const outputs=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',a,dims)})
 const out=outputs.predicted_depth||outputs.depth||outputs[session.outputNames[0]]
 if(out.data.length!==W*H)throw Error('Неожиданный размер карты')
 const raw=new Float32Array(out.data);
 if(v3)for(let i=0;i<raw.length;i++)raw[i]=1/Math.max(1e-6,raw[i])
 const sorted=raw.slice().sort(),lo=sorted[Math.floor(.002*raw.length)],hi=sorted[Math.floor(.998*raw.length)]
 if(!Number.isFinite(lo+hi)||!(hi>lo))throw Error('У карты нет диапазона глубины')
 const w=pic.width,h=pic.height,full=bilinear(raw,W,H,w,h)
 const data=Uint8Array.from(full,t=>Math.max(0,Math.min(255,Math.round(255*(t-lo)/(hi-lo)))))
 return {w,h,data,W,H,lo,hi}
}
