// Rectified horizontal stereo. Census Hamming cost, 4 independent scanline
// optimizations, subpixel quadratic refinement and an actual reverse pass.
function census(a,w,h){
 const v=new Uint32Array(w*h);
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  let p=y*w+x,z=0;
  for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++)z=(z<<1)|(a[p+r*w+c]<a[p]);
  v[p]=z
 }
 return v
}
function densePair(a,b,w,h,sign=-1,D=64){
 const n=w*h;if(w<40||h<20||a.length!==n||b.length!==n||n*D>19000000)throw Error('Проверь размеры стереопары');
 const left=census(a,w,h),right=census(b,w,h);
 const cost=new Uint8Array(n*D),scores=new Uint16Array(n*D);
 function one(A,B,gray,s){
  cost.fill(40);scores.fill(0);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   const i=y*w+x,end=Math.min(D,s===1?w-x-2:x-1);
   for(let d=0;d<end;d++){
    let q=A[i]^B[i+s*d];q=q-((q>>>1)&0x55555555);q=(q&0x33333333)+((q>>>2)&0x33333333);
    cost[i*D+d]=(((q+(q>>>4))&0x0f0f0f0f)*0x01010101)>>>24
   }
  }
  let prev=new Int32Array(D+2),cur=new Int32Array(D+2);
  for(let step of [1,-1,w,-w]){
   const hor=Math.abs(step)===1;
   for(let line=0;line<(hor?h:w);line++){
    let p=(hor?line*w:line)+(step<0?(hor?w-1:n-w):0);
    prev.fill(0);prev[0]=prev[D+1]=cur[0]=cur[D+1]=1000;let min=0;
    for(let u=0;u<(hor?w:h);u++,p+=step){
     let next=1000,edge=u?Math.abs(gray[p]-gray[p-step]):0;
     const P2=min+(edge>36?12:edge>14?23:42);
     for(let k=1;k<=D;k++){
      let i=p*D+k-1,l=cost[i]+Math.min(prev[k],prev[k-1]+4,prev[k+1]+4,P2)-min;
      scores[i]+=l;cur[k]=l;if(l<next)next=l
     }
     let tmp=cur;cur=prev;prev=tmp;min=next
    }
   }
  }
  const disp=new Float32Array(n),margin=new Uint8Array(n);
  for(let i=0;i<n;i++){
   let p=i*D,win=0,runner=999;
   for(let d=1;d<D;d++)if(scores[p+d]<scores[p+win])win=d;
   for(let d=0;d<D;d++)if(Math.abs(d-win)>1)runner=Math.min(runner,scores[p+d]);
   let lo=scores[p+win-1],hi=scores[p+win+1],q=scores[p+win];
   disp[i]=win>0&&win<D-1?win+.5*(lo-hi)/Math.max(1,lo+hi-2*q):win;
   margin[i]=Math.max(0,Math.min(255,runner-q))
  }
  return {disp,margin}
 }
 const L=one(left,right,a,sign),R=one(right,left,b,-sign),conf=new Uint8Array(n);
 for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){
  const i=y*w+x,d=L.disp[i],rx=Math.round(x+sign*d),j=y*w+rx;
  if(rx<3||rx>=w-3||d<.35||d>D-1.1)continue;
  const err=Math.abs(d-R.disp[j]),gap=Math.min(L.margin[i],R.margin[j]);
  if(err>1||gap<6)continue;
  conf[i]=Math.min(255,Math.round(255*Math.min(1,gap/36)*(1-err*.6)))
 }
 return {w,h,disp:L.disp,conf}
}
function halfLuma(pair){
 const w=pair.u>>1,h=pair.v>>1;
 function half(src){
  let dst=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let j=y*pair.u*2+2*x;
   dst[y*w+x]=(src[j]+src[j+1]+src[j+pair.u]+src[j+pair.u+1]+2)>>2
  }
  return dst
 }
 return {w,h,a:half(pair.a),b:half(pair.b)}
}
function denseOppo(pair,T,base){
 const {a,b,w,h}=halfLuma(pair);
 const raw=densePair(a,b,w,h,1,40);
 const [ang,scale,dy,dx]=T,c=Math.cos(ang)*scale,s=Math.sin(ang)*scale;
 const W=base.w,H=base.h,n=W*H,ori=pair.ori,conf=new Uint8Array(n),disp=new Uint16Array(n),data=new Uint8Array(base.data);
 let points=[],count=0;
 for(let v=0;v<H;v++)for(let u=0;u<W;u++){
  let x=[2,3,6,7].includes(ori)?W-1-u:u,y=[3,4,7,8].includes(ori)?H-1-v:v;
  if(ori>=5)[x,y]=[y,x];
  x-=pair.w/2;y-=pair.h/2;
  let px=Math.floor((c*x-s*y+pair.u/2+dx+.5)/2),py=Math.floor((c*y+s*x+pair.v/2+dy+.5)/2);
  if(px<0||py<0||px>=w||py>=h)continue;
  let i=v*W+u,k=py*w+px;
  if(raw.conf[k]<26)continue;
  conf[i]=raw.conf[k];disp[i]=Math.round(raw.disp[k]*200);count++;
  if((v%5===2)&&(u%5===2)&&conf[i]>=128)points.push([i,0,conf[i],disp[i]])
 }
 if(points.length<60||count<n*.025)throw Error('Слишком мало согласованных точек. Оставлена прежняя карта.');
 const cv=calibration(base,points);
 let mean=0,mm=0,bm=0,z=0,zz=0;
 for(const [i,,,d] of points){
  const t=base.data[i];mean+=d;mm+=d*d;z+=t;zz+=t*t;bm+=d*t
 }
 const N=points.length,cor=(N*bm-mean*z)/Math.sqrt(Math.max(1,(N*mm-mean*mean)*(N*zz-z*z)));
 if(!(cor>.35))throw Error('У SGM слабая связь с рангами OPPO. Проверь совмещение кадров.');
 let accepted=0,sum=0;
 for(let i=0;i<n;i++)if(conf[i]){
  const value=Math.round(cv(disp[i]));data[i]=value;sum+=Math.abs(base.data[i]-value);if(conf[i]>=128)accepted++
 }
 return {w:W,h:H,data,conf,count,accepted,cor,mae:sum/count}
}
function rectifiedMap(a,b,w,h){
 const raw=densePair(a,b,w,h);
 const n=w*h,conf=raw.conf;
 const indices=[];let strict=0;
 for(let i=0;i<n;i++)if(conf[i]>=26){indices.push(raw.disp[i]);if(conf[i]>=128)strict++}
 if(indices.length<n*.10||strict<n*.02)throw Error('Недостаточно совпадений. Нужна выровненная пара одного размера, левый кадр первым.');
 indices.sort((a,b)=>a-b);
 let lo=indices[Math.floor(indices.length*.015)],hi=indices[Math.floor(indices.length*.985)];
 if(hi-lo<1)throw Error('Недостаточный перепад параллакса');
 function interpolate(cut){
 const data=new Uint8Array(n);
 const dist=new Float32Array(n).fill(1e6);
 for(let i=0;i<n;i++)if(conf[i]>=cut){dist[i]=0;data[i]=Math.round(255*clamp01((raw.disp[i]-lo)/(hi-lo)))}
 function relax(i,k){
  if(!dist[i]||dist[k]>=dist[i])return;
  const cost=dist[k]+1+Math.abs(a[i]-a[k])*.08;
  if(cost<dist[i]){dist[i]=cost;data[i]=data[k]}
 }
 for(let pass=0;pass<2;pass++){
  for(let i=0;i<n;i++){if(i%w)relax(i,i-1);if(i>=w)relax(i,i-w)}
  for(let i=n-1;i>=0;i--){if((i+1)%w)relax(i,i+1);if(i<n-w)relax(i,i+w)}
 }
 return data
 }
 return {w,h,disp:raw.disp,data:interpolate(26),strictData:interpolate(128),conf,count:indices.length,accepted:strict,lo,hi}
}
