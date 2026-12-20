const clamp01=x=>Math.max(0,Math.min(1,x));
function disperse(base,match){
 const {w,h,data}=base,n=w*h,acc=new Float32Array(n),weights=new Float32Array(n);
 for(let [i,z,q] of match.points){
  let x=i%w,y=i/w|0;
  for(let v=Math.max(0,y-24);v<=Math.min(h-1,y+24);v++){
   for(let u=Math.max(0,x-24);u<=Math.min(w-1,x+24);u++){
    let j=v*w+u,d2=(u-x)**2+(v-y)**2;
    if(d2>=576)continue;
    let k=(1-d2/576)**2*q/255/(1+((data[j]-data[i])/10)**2);
    acc[j]+=z*k;weights[j]+=k;
   }
  }
 }
 const values=new Uint8Array(n),conf=new Uint8Array(n);let used=0;
 for(let i=0;i<n;i++){
  let q=clamp01(weights[i]*.8);
  values[i]=q?Math.round(acc[i]/weights[i]):data[i];
  conf[i]=Math.round(q*255);if(q>.1)used++
 }
 return {data:values,conf,w,h,count:match.points.length,coverage:Math.round(100*used/n)}
}
function alignTo(src,base,inv=false){
 const {w,h}=base,n=w*h,values=new Uint8Array(n),conf=src.conf?new Uint8Array(n):null;
 let a=0,b=0,aa=0,ab=0,used=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,j=Math.floor((y+.5)*src.h/h)*src.w+Math.floor((x+.5)*src.w/w);
  let t=src.data[j];if(inv)t=255-t;
  values[i]=t;if(conf)conf[i]=src.conf[j];
  if(i%13===0&&(!conf||conf[i]>25)){
   const v=base.data[i];a+=t;b+=v;aa+=t*t;ab+=t*v;used++
  }
 }
 if(used&&base!==src){
  const m=(ab*used-a*b)/Math.max(1,aa*used-a*a);
  if(m>.04)for(let i=0;i<n;i++)values[i]=Math.round(255*clamp01((m*(values[i]-a/used)+b/used)/255));
 }
 return {w,h,data:values,conf}
}
function fuse(src,s){
 const base=src.oppo||src.sgm||src.external||src.ai||src.ai3||src.aif||src.stack||src.manual;
 if(!base)return null;
 const {w,h}=base,n=w*h,data=new Uint8Array(n),arr=[];
 for(const k of ['oppo','stereo','ai','ai3','aif','external','stack','manual','sgm','filled']){
  const m=src[k];if(!m||!s[k])continue;
  let inv=k==='external'&&s.reverse;
  if(k!=='stereo'&&k!=='filled'&&!(k==='sgm'&&src.oppo&&m.cor)&&(m!==base||inv)){
   if(m.ref!==base||m.flip!==inv){m.cache=alignTo(m,base,inv);m.ref=base;m.flip=inv}
   arr.push([m.cache,s[k],k])
  }else arr.push([m,s[k],k])
 }
 for(let i=0;i<n;i++){
  let sum=0,q=0;
  const protect=s.guard&&s.oppo>0&&src.oppo;
  const original=base.data[i];
  let correction=protect&&s.stereo&&src.stereo?.proposal?(src.stereo.proposal[i]-original)*Math.min(1,s.stereo/Math.max(1,s.oppo)):0;
  if(protect&&s.agreement&&src.sgm?.cor&&correction){
    const diff=src.sgm.data[i]-original;
    if(src.sgm.conf[i]<128||diff*correction<=0||Math.abs(diff)>=14)correction=0;
  }
  for(let j=0;j<arr.length;j++){
   let m=arr[j][0],k=arr[j][1]*(m.conf?m.conf[i]/255:1);
   const key=arr[j][2];if(key==='stereo'&&m.conf&&m.conf[i]<26&&!s.oppo)continue;
   if(key==='sgm'&&m.conf[i]<(s.strict?128:26))continue;
   if(protect&&key==='stereo')continue;
   if(protect&&key==='oppo'){sum+=k*(original+correction);q+=k;continue}
   if(protect&&key!=='manual'){
    const d=Math.abs(m.data[i]-original);
    if(d>32||src.stereo?.edge?.[i])continue;
    k*=.45/(1+(d/12)**2)
   }
   sum+=k*m.data[i];q+=k
  }
  data[i]=q?Math.round(sum/q):(s.strict&&base.strictData?base.strictData[i]:base.data[i])
 }
 return {w,h,data}
}
// Focus stack in ascending filename order, nearest first. Estimate small translations
// by matching gradients in a sparse grid, then compare local Laplacian energy.
function stack(frames,pic){
 const {width:w,height:h}=pic,n=w*h;
 function gray(f){
  if(f.width!==w||f.height!==h)throw Error('Размер кадров серии отличается');
  return Float32Array.from({length:n},(_,i)=>.3*f.data[4*i]+.59*f.data[4*i+1]+.11*f.data[4*i+2])
 }
 let ref=gray(pic),best=new Float32Array(n),second=new Float32Array(n),data=new Uint8Array(n),conf=new Uint8Array(n);
 frames.forEach((f,k)=>{
  const g=gray(f);
  let lowest=Infinity,offset=0;
  for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++){
   let err=0,count=0;
   for(let v=15;v<h-15;v+=11)for(let u=15;u<w-15;u+=11){
    const i=v*w+u;err+=Math.abs(ref[i]-g[i+y*w+x]);count++
   }
   if(err/count<lowest){lowest=err/count;offset=y*w+x}
  }
  if(lowest>28)throw Error('Не удалось совместить кадр '+(k+1)+'. Нужен один ракурс.');
  const a=new Float64Array(n);
  for(let y=1;y<h-1;y++){
   let sum=0;
   for(let x=1;x<w-1;x++){
    const i=y*w+x,j=i+offset;
    if(j>w&&j<n-w-1)sum+=(4*g[j]-g[j-1]-g[j+1]-g[j-w]-g[j+w])**2;
    a[i]=sum+a[i-w]
   }
  }
  const r=8*w+8;
  for(let y=9;y<h-9;y++)for(let x=9;x<w-9;x++){
   const i=y*w+x,v=a[i+r]+a[i-r]-a[i+r-16]-a[i-r+16];
   if(v>best[i]){second[i]=best[i];best[i]=v;data[i]=Math.round(255*(1-k/(frames.length-1)))}
   else second[i]=Math.max(v,second[i])
  }
 });
 let count=0;
 for(let i=0;i<n;i++){
  conf[i]=Math.round(255*clamp01(2*(best[i]-second[i])/(best[i]+5000)));
  if(conf[i]>30)count++
 }
 if(count<n*.015)throw Error('Серия не даёт различимого изменения резкости');
 // Fill regions without evidence, retaining confidence for fusion.
 let total=0,sum=0;
 for(let i=0;i<n;i++){total+=conf[i];sum+=data[i]*conf[i]}
 for(let i=0;i<n;i++)if(conf[i]<20)data[i]=sum/total;
 for(let k=0;k<4;k++)for(let i=w;i<n-w;i++)if(conf[i]<75)data[i]=(data[i-w]+data[i+w]+data[i-1]+data[i+1])/4;
 return {w,h,data,conf}
}

// Robust monotone mapping from subpixel disparity to OPPO rank.
// Pool adjacent violators on block medians, with bounded extrapolation.
function calibration(base,points){
 const bins=[],ordered=points.slice().sort((a,b)=>a[3]-b[3]),k=Math.max(18,Math.ceil(points.length/56));
 for(let i=0;i<ordered.length;i+=k){
  const block=ordered.slice(i,i+k),x=block[block.length>>1][3];
  const y=block.map(p=>base.data[p[0]]).sort((a,b)=>a-b)[block.length>>1];
  bins.push({x,y,n:block.length});
  while(bins.length>1){
   const b=bins.at(-1),a=bins.at(-2);if(b.y>=a.y&&b.x>a.x)break;
   a.x=(a.x*a.n+b.x*b.n)/(a.n+b.n);a.y=(a.y*a.n+b.y*b.n)/(a.n+b.n);a.n+=b.n;bins.pop()
  }
 }
 return x=>{
  let i=0;while(i<bins.length-1&&x>bins[i].x)i++;
  let b=bins[i],a=bins[i-1];
  if(!a||x>=b.x)return b.y;
  return a.y+(x-a.x)*(b.y-a.y)/(b.x-a.x)
 }
}
function refine(base,match,pic){
 const {w,h,data}=base,n=w*h;
 const convert=calibration(base,match.points),points=match.points.map(([i,z,q,d])=>[i,Math.round(convert(d)),q,d]);
 const result=disperse(base,{points});
 const lum=new Uint8Array(n),edge=new Uint8Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let i=y*w+x,k=4*(Math.floor((y+.5)*pic.height/h)*pic.width+Math.floor((x+.5)*pic.width/w));
  lum[i]=.299*pic.data[k]+.587*pic.data[k+1]+.114*pic.data[k+2];
  if(x<3||x>=w-3||y<3||y>=h-3){edge[i]=1;continue}
  edge[i]=+(Math.max(Math.abs(data[i-3]-data[i+3]),Math.abs(data[i-3*w]-data[i+3*w]))>8)
 }
 const sum=new Float32Array(n),m1=new Float32Array(n),m2=new Float32Array(n),ss=new Float32Array(n);
 const limit=match.score<.72?0:match.score<.85?.65:1;
 let eligible=0;
 for(const [i,z,q] of points){
  const x=i%w,y=i/w|0,delta=z-data[i];
  if(edge[i]||q<60||Math.abs(delta)>24)continue;
  eligible++;
  for(let v=Math.max(0,y-25);v<=Math.min(h-1,y+25);v++)for(let u=Math.max(0,x-25);u<=Math.min(w-1,x+25);u++){
   const j=v*w+u,d=(v-y)**2+(u-x)**2;
   if(edge[j]||d>=625||Math.abs(data[i]-data[j])>10)continue;
   const mid=((v+y)>>1)*w+((x+u)>>1);
   if(edge[mid]||Math.abs(data[mid]-data[i])>10)continue;
   const k=(q/255)*(1-d/625)**2/(1+((data[i]-data[j])/5)**2+((lum[i]-lum[j])/54)**2);
   sum[j]+=k;ss[j]+=k*k;m1[j]+=k*delta;m2[j]+=k*delta*delta;
  }
 }
 let support=new Uint8Array(n),proposal=new Uint8Array(data),count=0;
 for(let i=0;i<n;i++){
  if(edge[i]||sum[i]<.38||sum[i]**2<2.35*ss[i])continue;
  let mean=m1[i]/sum[i],sd=Math.sqrt(Math.max(0,m2[i]/sum[i]-mean*mean));
  if(sd>6||Math.abs(mean)>16||Math.abs(mean)<Math.max(1.25,sd*.75))continue;
  const rel=limit*Math.min(1,sum[i]/1.45)/(1+(sd/3.5)**2);
  let correction=Math.max(-7,Math.min(7,mean*.8*rel));
  support[i]=Math.round(255*rel);proposal[i]=Math.max(0,Math.min(255,Math.round(data[i]+correction)));
  if(proposal[i]!==data[i])count++
 }
 return {...result,support,proposal,edge,eligible,countMatched:points.length,changed:count,registration:match.score}
}
