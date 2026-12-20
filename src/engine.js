// Disk splatting in linear light. A ring of row differences keeps the memory
// proportional to radius * width, independent of image height. Near layers
// suppress contribution from objects behind them. Undersampled gaps normalize.
function sample(map,x,y,inv=false){
 const X=Math.max(0,Math.min(map.w-1,Math.round(x*(map.w-1))));
 const Y=Math.max(0,Math.min(map.h-1,Math.round(y*(map.h-1))));
 const a=map.data[Y*map.w+X]/255;
 const val=map.native?1-a**map.exp:a;
 return inv?1-val:val;
}
function median(map,x,y,inv){
 const a=[];
 for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++)a.push(sample(map,x+u/map.w,y+v/map.h,inv));
 return a.sort((a,b)=>a-b)[12];
}

function plane(p,map){
 let [x,y]=p.pos,b=p.sx/100,c=p.sy/100;
 return [median(map,x,y,false)+p.shift/100-b*x-c*y,b,c];
}
function solve(points,map){
 const [[x,y],[i,j],[k,l]]=points,[z,u,v]=points.map(p=>median(map,...p,false));
 const d=(i-x)*(l-y)-(k-x)*(j-y);
 if(Math.abs(d)<.004)throw Error('Точки почти на одной прямой. Выбери третью дальше.');
 const sx=100*((u-z)*(l-y)-(v-z)*(j-y))/d,sy=100*((i-x)*(v-z)-(k-x)*(u-z))/d;
 if(Math.max(Math.abs(sx),Math.abs(sy))>300)throw Error('Слишком крутой наклон. Разнеси точки дальше.');
 return {pos:[x,y],shift:0,sx,sy}
}
// z is an assumed affine inverse object distance. Model scale 1/K,
// equivalent 36 mm long edge. Radius in px per 1000px, positive near.
// Inverse axial distance (1/m) is affine in relative proximity, assuming
// rectified stereo or inverse-depth network output. Estimates extrapolate.
function measurePatch(m,pt){
 const z=median(m,...pt),a=[];
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)
  a.push(Math.abs(sample(m,pt[0]+dx/m.w,pt[1]+dy/m.h)-z));
 a.sort((a,b)=>a-b);
 return {z,spread:a[19]}
}
function sceneRange(s,m){
 const fallback=error=>({error,calibrated:false,near:1/s.front,far:1/s.rear});
 if(!s.anchors)return fallback('');
 const [a,b]=s.anchors;
 if(![a,b].every(t=>Number.isFinite(t.m)&&t.m>=.25&&t.m<=1e5))return fallback('Введи расстояния от 0,25 до 100 000 м.');
 if(!(a.m<b.m))return fallback('Вторая точка должна быть дальше первой.');
 const u=measurePatch(m,a.pos),v=measurePatch(m,b.pos),dz=u.z-v.z;
 if(dz<0)return fallback('Карта показывает обратный порядок. Проверь точки и инверсию глубины.');
 if(dz<.04)return fallback('По карте точки почти на одной глубине. Выбери более далёкий ориентир.');
 if(Math.max(u.spread,v.spread)>Math.min(.08,dz*.45))return fallback('В точке скачок глубины. Отметь середину объекта, дальше от края.');
 const slope=(1/a.m-1/b.m)/dz,far=1/b.m-slope*v.z,near=far+slope;
 if(near>1000/(1.15*s.focal))return fallback('Ближняя граница попала внутрь фокусного расстояния. Проверь дистанции или уменьши фокусное.');
 return {near,far,calibrated:true,error:'',low:v.z,high:u.z}
}
function inverseMetres(range,z){
 return Math.max(0,range.far+(range.near-range.far)*Math.min(1,Math.max(0,z)))
}
function safeScale(s,range){
 return Math.max(1,Math.min(250,Math.floor(1000/(1.15*s.focal*range.near))))
}
function miniOptics(s,m){
 const range=sceneRange(s,m),f=s.focal,K=Math.min(s.scale,safeScale(s,range))
 const inv=z=>K/1000*inverseMetres(range,z)
 const [a,b,c]=plane(s.A,m),[d,e,g]=plane(s.B,m)
 const gain=1000*f*f/(72*s.aperture)
 const radius=(z,q)=>gain*(inv(z)-inv(q))/(1-f*inv(q))
 function raw(x,y,z){
  const r=radius(z,a+b*x+c*y)
  if(!s.dual)return r
  let t=radius(z,d+e*x+g*y);return Math.abs(t)<Math.abs(r)?t:r
 }
 return {K,range,inv,raw,radius,coc:(x,y,z)=>Math.max(-1,Math.min(1,raw(x,y,z)/42))}
}
function miniStats(s,m){
 const p=miniOptics(s,m),vals=[]
 let near=0,far=0,sharp=0,clip=0
 for(let j=0;j<48;j++)for(let i=0;i<64;i++){
  const x=(i+.5)/64,y=(j+.5)/48,v=p.raw(x,y,sample(m,x,y))
  vals.push(Math.abs(v))
  if(Math.abs(v)<.6)sharp++;else if(v>0)near++;else far++
  if(Math.abs(v)>42)clip++
 }
 vals.sort((a,b)=>a-b)
 const n=vals.length
 return {K:p.K,near:near/n,far:far/n,sharp:sharp/n,clip:clip/n,p85:vals[Math.floor(.85*n)]}
}
function tuneScale(s,m){
 let l=1,h=safeScale(s,sceneRange(s,m))
 while(l<h){
  let scale=(l+h)>>1
  const q=miniStats({...s,scale},m)
  if(q.p85<9&&q.clip<.03)l=scale+1;else h=scale
 }
 return l
}

function optics(s,map){
 if(s.mini)return miniOptics(s,map).coc;
 const [a,b,c]=plane(s.A,map),[d,e,f]=plane(s.B,map);
 const gain=2.8/s.aperture/(s.fade*.01),power=s.curve/100,width=s.width*.01;
 return (x,y,z)=>{
  let t=z-a-b*x-c*y;
  if(s.dual){
   let u=z-d-e*x-f*y;
   if(Math.abs(u)<Math.abs(t))t=u;
  }
  let k=Math.min(1,Math.max(0,(Math.abs(t)-width)*gain));
  return (t>0?s.near:-s.far)*.01*(k**power)
 }
}
function radiusFor(w,h,s){return Math.min(260,Math.round(Math.max(w,h)*(s.mini?42:s.blur)/1000))}
const linear=new Float32Array(256),gamma=new Uint8ClampedArray(8193);
for(let i=0;i<256;i++){const x=i/255;linear[i]=x<.04045?x/12.92:((x+.055)/1.055)**2.4}
for(let i=0;i<=8192;i++){const x=i/8192;gamma[i]=255*(x<.0031308?12.92*x:1.055*x**(1/2.4)-.055)}
function encode(value){return gamma[Math.min(8192,Math.max(0,Math.round(value*8192)))]}
function render(src,w,h,map,s,progress=()=>{}){
 const N=w*h,res=new Uint8ClampedArray(N*4),long=Math.max(w,h),use=!!(s.depth&&map);
 const maxR=use?radiusFor(w,h,s):0,layers=use&&maxR?7:1;
 const coc=use?optics(s,map):null;
 const extra=2**(s.lights||0)-1;
 const ct=1+s.contrast/100,sat=1+s.sat/100,temp=s.warm*.42;
 const ring=2*maxR+1;
 // Identical output columns, bounded scanline memory. Each tile sees all
 // contributing sources, including a full blur radius beyond both sides.
 const full=w,tile=Math.min(w,Math.max(320,Math.floor(44*1024*1024/(ring*16*layers))-1)),stride=(tile+1)*4*layers;
 const accum=new Float32Array(stride*ring);
 const weight=new Float32Array(maxR+1),span=[];
 for(let r=0;r<=maxR;r++){
  const line=new Int16Array(2*r+1);
  let area=0;
  for(let j=-r;j<=r;j++){
   const d=Math.floor(s.iris==="hex"?Math.min((r+.3)*.866,(r+.3-Math.abs(j))*1.732):s.iris==="square"?r:Math.sqrt((r+.35)**2-j*j));line[j+r]=d;area+=1+d*2;
  }
  span.push(line);weight[r]=1/area;
 }
 const sums=new Float64Array(4*layers);
 const dmap=use?Float32Array.from(map.data,k=>{
   const u=map.native?1-(k/255)**map.exp:k/255;return s.inv?1-u:u;
 }):null;
 for(let origin=0;origin<full;origin+=tile){
  w=Math.min(tile,full-origin)
  accum.fill(0)
 for(let row=0;row<h+maxR;row++){
  if(row<h){
   const ny=(row+.5)/h, my=use?Math.max(0,Math.min(map.h-1,ny*map.h-.5)):0;
   const top=Math.floor(my),Y=use?top*map.w:0,Y2=use?Math.min(top+1,map.h-1)*map.w:0,t=my-top;
   for(let x=Math.max(-origin,-maxR);x<Math.min(w+maxR,full-origin);x++){
    const nx=(origin+x+.5)/full,index=(row*full+origin+x)*4;
    let delta=0,z=0;
    if(use){
      const mx=Math.max(0,Math.min(map.w-1,nx*map.w-.5)),X=Math.floor(mx),X2=Math.min(map.w-1,X+1),u=mx-X;
      z=(1-t)*(dmap[Y+X]*(1-u)+dmap[Y+X2]*u)+t*(dmap[Y2+X]*(1-u)+dmap[Y2+X2]*u);
      delta=coc(nx,ny,z);
    }
    const exact=maxR*Math.abs(delta)
    // Optional scene-referred highlight estimate. The kernel mass stays one.
    const a0=linear[src[index]],a1=linear[src[index+1]],a2=linear[src[index+2]]
    let light=1
    if(extra&&exact>.5){
     const v=Math.max(0,Math.min(1,(.2126*a0+.7152*a1+.0722*a2-.68)/.31))
     light+=extra*v*v*(3-2*v)*Math.min(1,(exact-.5)/2)
    }
    const lower=Math.floor(exact),blend=exact<7&&exact-lower>.005;
    for(let step=0;step<=(blend?1:0);step++){
    const r=blend?lower+step:Math.round(exact);
    const alpha=weight[r]*(blend?(step?exact-lower:1+lower-exact):1),rr=a0*light*alpha,gg=a1*light*alpha,bb=a2*light*alpha;
    const level=Math.min(layers-1,Math.floor(z*layers))*(w+1)*4;
    const line=span[r];
    let p=(Math.max(0,row-r)%ring)*stride;
    const jmax=Math.min(h-row-1,r);
    for(let j=Math.max(-row,-r);j<=jmax;j++){
      const extent=line[j+r];if(x+extent<0||x-extent>=w){p+=stride;if(p>=accum.length)p=0;continue}
      const lo=p+level+Math.max(0,x-extent)*4,hi=p+level+Math.min(w,x+1+extent)*4;
      accum[lo]+=rr;accum[lo+1]+=gg;accum[lo+2]+=bb;accum[lo+3]+=alpha;
      accum[hi]-=rr;accum[hi+1]-=gg;accum[hi+2]-=bb;accum[hi+3]-=alpha;
      p+=stride;if(p>=accum.length)p=0;
    }
    }
   }
  }
  if(row<maxR)continue;
  const y=row-maxR,base=y%ring*stride;
  sums.fill(0);
  for(let x=0;x<w;x++){
    if(x>=w)break;const i=(y*full+origin+x)*4;
    let R=0,G=0,B=0,W=0,open=1;
    for(let l=layers-1;l>=0;l--){
      const j=base+x*4+l*(w+1)*4,q=l*4;
      sums[q]+=accum[j];sums[q+1]+=accum[j+1];sums[q+2]+=accum[j+2];sums[q+3]+=accum[j+3];
      const alpha=sums[q+3];
      if(alpha<1e-5)continue;
      R+=open*sums[q];G+=open*sums[q+1];B+=open*sums[q+2];W+=open*alpha;
      open*=1-Math.min(1,alpha)*s.occlusion/100;
    }
    // Pull colour only for the uncovered fraction on the near side of a depth
    // step. All coordinates are global, so searches also cross tile seams.
    if(s.reveal>0&&s.occlusion>0&&use&&W<.995&&W>0.0001){
     const X=origin+x,nx=(X+.5)/full,ny=(y+.5)/h;
     const z=dmap[Math.floor(ny*map.h)*map.w+Math.floor(nx*map.w)];
     const radius=maxR*coc(nx,ny,z),limit=Math.ceil(radius);
     if(radius>=1&&X>=limit&&X<full-limit&&y>=limit&&y<h-limit){
      let cr=0,cg=0,cb=0,norm=0,closest=0;
      for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
       if(!u&&!v)continue;
       const end=u&&v&&s.iris!=='square'?Math.ceil(radius*.70711):limit;
       let low=0;
       for(let k=1;;k=Math.min(k*2,end)){
        const tx=X+k*u,ty=y+k*v;
        const back=dmap[Math.floor((ty+.5)*map.h/h)*map.w+Math.floor((tx+.5)*map.w/full)];
        if(back<z-.085){
         let high=k;
         while(high-low>1){
          const mid=(high+low)>>1;
          if(dmap[Math.floor((y+mid*v+.5)*map.h/h)*map.w+Math.floor((X+mid*u+.5)*map.w/full)]<z-.085)high=mid;
          else low=mid
         }
         const dist=high*(u&&v?1.414:1);
         if(closest&&dist>closest*2.5)break;
         if(!closest||dist<closest)closest=dist;
         // Take samples just inside the revealed surface. Don't cross a second step.
         const pad=Math.max(1,Math.round(.5*Math.max(full/map.w,h/map.h)));
         for(let a=0;a<3;a++){
          const j=high+a*pad,xx=X+j*u,yy=y+j*v;
          if(xx<0||xx>=full||yy<0||yy>=h)break;
          const d=dmap[Math.floor((yy+.5)*map.h/h)*map.w+Math.floor((xx+.5)*map.w/full)];
          if(d>=z-.085||Math.abs(back-d)>.085)continue;
          const p=4*(yy*full+xx),q=1/((1+dist*dist)*(1+a));
          cr+=q*linear[src[p]];cg+=q*linear[src[p+1]];cb+=q*linear[src[p+2]];norm+=q
         }
         break
        }
        if(k===end)break;
        low=k
       }
      }
      if(norm){
       const mass=(1-W)*s.reveal*.01*s.occlusion*.01;
       R+=mass*cr/norm;G+=mass*cg/norm;B+=mass*cb/norm;W+=mass
      }
     }
    }
    const r=W>1e-5?encode(R/W):src[i],g=W>1e-5?encode(G/W):src[i+1],b=W>1e-5?encode(B/W):src[i+2];
    const gray=.2126*r+.7152*g+.0722*b;
    res[i]=((r-gray)*sat+gray-128)*ct+128+temp;
    res[i+1]=((g-gray)*sat+gray-128)*ct+128;
    res[i+2]=((b-gray)*sat+gray-128)*ct+128-temp;
    res[i+3]=255;
  }
  accum.fill(0,base,base+stride);
  if((y&127)===0)progress(Math.round((origin+w*(y+1)/h)/full*100));
 }
 }
 return res;
}
