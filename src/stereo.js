function getPair(raw,w,h,ori,ordinal){
 const n=w*h,v=new DataView(raw.buffer,raw.byteOffset,raw.length),at=i=>v.getUint32(i,true);
 let p=824+7*n+n/4;
 if(!ordinal){
  const k=768+n*(6+raw[36]+raw[37]+raw[38]);
  if(k+56>raw.length||at(k+16)!==4*n)return;
  p=k+56+at(k+28)*at(k+32);
 }
 if(p+8+3*n>raw.length||n%2||n>2500000)return;
 const u=at(p),v0=at(p+4);
 if(!((u===w&&v0===h)||(u===h&&v0===w)))return;
 return {a:raw.slice(p+8,p+8+n),b:raw.slice(p+8+1.5*n,p+8+2.5*n),w,h,u,v:v0,ori,ordinal}
}
function stereo({a,b,w,h,u,v,ori,ordinal},map,pic){
 const W=map.w,H=map.h,L=pic.width,K=pic.height;
 const addr=(x,y)=>{
  let i=ori>=5?y:x,j=ori>=5?x:y;
  if([2,3,6,7].includes(ori))i=W-1-i;
  if([3,4,7,8].includes(ori))j=H-1-j;
  return j*W+i;
 };
 const spots=[];
 for(let y=20;y<h-20;y+=18)for(let x=20;x<w-20;x+=18){
  let addr0=addr(x,y),p=4*(Math.floor((Math.floor(addr0/W)+.5)*K/H)*L+Math.floor((addr0%W+.5)*L/W));
  spots.push([x-w/2,y-h/2,.299*pic.data[p]+.587*pic.data[p+1]+.114*pic.data[p+2]]);
 }
 function score([r,z,dy,dx]){
  const c=Math.cos(r)*z,s=Math.sin(r)*z;
  let A=0,B=0,AA=0,BB=0,AB=0,n=0;
  for(const [x,y,l] of spots){
   let X=Math.round(c*x-s*y+u/2+dx),Y=Math.round(c*y+s*x+v/2+dy);
   if(X<0||X>=u||Y<0||Y>=v)continue;
   let g=a[Y*u+X];if(g<3)continue;
   A+=l;B+=g;AA+=l*l;BB+=g*g;AB+=l*g;n++
  }
  return n<spots.length*.4?-2:(AB*n-A*B)/Math.sqrt(Math.max(1,(AA*n-A*A)*(BB*n-B*B)))-.18*(1-n/spots.length)
 }
 let best=-Infinity,T;
 for(let [r,z] of [[1.84,.70],[-.01,.945],[-2.31,.67],[1.514,.82],[0,1],[Math.PI/2,1],[-Math.PI/2,1]]){
  let t=[r,z,0,0],q=score(t);
  for(let d of [16,8,4,2,1,.5])for(let it=0;it<2;it++)for(let j of [2,3,1,0]){
    const p=t.slice();
    for(let dir of [-1,1]){let tt=p.slice();tt[j]+=dir*d/(j<2?350:1);let qq=score(tt);if(qq>q){q=qq;t=tt}}
  }
  if(q>best){best=q;T=t}
 }
 if(best<.52)throw Error('Не удалось совместить стереопару с JPEG');
 const [r,z,dy,dx]=T,c=Math.cos(r)/z,s=Math.sin(r)/z,pts=[];
 const offsets=[];
 for(let j=-8;j<=8;j+=2)for(let i=-8;i<=8;i+=2)offsets.push(j*u+i);
 const N=offsets.length,tmp=new Float32Array(N),scores=new Float32Array(70);
 for(let y=12;y<v-12;y+=9)for(let x=14;x<u-10;x+=9){
  const X=x-u/2-dx,Y=y-v/2-dy;
  const px=Math.round(c*X+s*Y+w/2),py=Math.round(c*Y-s*X+h/2);
  if(px<0||px>=w||py<0||py>=h)continue;
  const idx=addr(px,py),k=y*u+x;
  let avg=0,ss=0;
  for(let i=0;i<N;i++)avg+=a[k+offsets[i]]/N;
  for(let i=0;i<N;i++){let t=tmp[i]=a[k+offsets[i]]-avg;ss+=t*t}
  if(ss<25*N)continue;
  let peak=0,d0=-1,j0=0;
  const end=Math.min(65,u-x-9);
  for(let d=-4;d<=end;d++){
   let val=-1,dj=0;
   for(let j=-1;j<=1;j++){
    let bb=0,b2=0,ab=0,p=k+d+j*u;
    for(let i=0;i<N;i++){const t=b[p+offsets[i]];bb+=t;b2+=t*t;ab+=tmp[i]*t}
    if(b2-bb*bb/N>N*9){const corr=ab/Math.sqrt(ss*(b2-bb*bb/N));if(corr>val){val=corr;dj=j}}
   }
   scores[d+4]=val;if(val>peak){peak=val;d0=d;j0=dj}
  }
  if(peak<.83||d0===end||d0<=-4)continue;
  let second=0;
  for(let d=-4;d<=end;d++)if(Math.abs(d-d0)>2)second=Math.max(second,scores[d+4]);
  if(peak-second<.04)continue;
  let l=scores[d0+3],r=scores[d0+5],disp=d0+.5*(r-l)/Math.max(.0001,2*peak-r-l);
  // Return match from the other view. Reject inconsistent or ambiguous round trips.
  const center=k+d0+j0*u;
  let mean=0,variance=0,back=-2,rx=0,runner=-2;
  for(let i=0;i<N;i++)mean+=b[center+offsets[i]]/N;
  for(let i=0;i<N;i++){const d=tmp[i]=b[center+offsets[i]]-mean;variance+=d*d}
  for(let dd=Math.max(-4,x+d0-u+9);dd<=Math.min(65,x+d0-8);dd++){
   let bestBack=-2;
   for(let ry=-1;ry<=1;ry++){
    let aa=0,aa2=0,ab=0,start=center-dd+ry*u;
    for(let i=0;i<N;i++){let a0=a[start+offsets[i]];aa+=a0;aa2+=a0*a0;ab+=tmp[i]*a0}
    let va=aa2-aa*aa/N;
    if(va>9*N)bestBack=Math.max(bestBack,ab/Math.sqrt(va*variance))
   }
   if(Math.abs(dd-d0)>2)runner=Math.max(runner,bestBack);
   if(bestBack>back){back=bestBack;rx=dd}
  }
  if(Math.abs(rx-disp)>1.05||back-runner<.035)continue;
  pts.push([idx,disp,1-(map.data[idx]/255)**map.exp,Math.min(1,Math.min(peak-second,back-runner)*6)*peak]);
 }
 // Calibrate the disparity on reliable correspondences only. Suppress outliers.
 let fit=pts,m,t,rho;
 for(let i=0;i<3;i++){
  let A=0,B=0,AA=0,BB=0,AB=0,n=fit.length;
  if(n<30)throw Error('Мало надёжных совпадений');
  for(let [,x,y] of fit){A+=x;B+=y;AA+=x*x;BB+=y*y;AB+=x*y}
  m=(n*AB-A*B)/(n*AA-A*A);t=(B-m*A)/n;
  rho=(n*AB-A*B)/Math.sqrt((n*AA-A*A)*(n*BB-B*B));
  const err=fit.map(([,x,y])=>Math.abs(m*x+t-y)).sort((a,b)=>a-b);
  const cut=Math.max(.04,3.5*err[n>>1]);
  fit=fit.filter(([,x,y])=>Math.abs(m*x+t-y)<=cut)
 }
 if(!(rho>.46&&m>0))throw Error('Стерео расходится с картой OPPO');
 return {T,score:best,rho,points:pts.map(([i,x,y,q])=>[i,Math.round(255*Math.min(1,Math.max(0,m*x+t))),Math.round(q*255),Math.round(x*100)])}
}
