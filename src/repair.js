// Fit a relative inverse depth field in the measured stereo coordinate system.
// No scan points enter this function. OPPO's ordinal data is treated separately.
function completeDepth(sgm,net,factory,strict=false,measure=false){
 const {w,h,conf,disp,lo,hi}=sgm,n=w*h,cut=strict?128:26;
 if(!net||!conf||conf.length!==n||net.w*net.h!==net.data.length||
    Math.abs(net.w*h/net.h/w-1)>.012||(!factory&&(!disp||!(hi>lo))))throw Error('Проверь размеры карт и стереопару');
 const ai=new Uint8Array(n),d=disp||Float32Array.from(sgm.data,t=>t/6);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)
  ai[y*w+x]=net.data[Math.floor((y+.5)*net.h/h)*net.w+Math.floor((x+.5)*net.w/w)];
 let m=0,b=0,cor=0;
 for(let it=0;it<5;it++){
  let a=0,c=0,f=0,aa=0,cc=0,ac=0;
  for(let i=0;i<n;i++)if(conf[i]>=128){
   const v=ai[i],t=d[i],q=it?Math.min(1,1.5/(Math.abs(v*m+b-t)+.0001)):1;
   a+=q*v;c+=q*t;aa+=q*v*v;cc+=q*t*t;ac+=q*v*t;f+=q
  }
  const den=aa*f-a*a;
  if(f<Math.max(40,n*.005)||den<f*f*4)throw Error('Слишком мало надёжных совпадений или плоская карта ИИ');
  m=(ac*f-a*c)/den;b=(c-a*m)/f;
  cor=(ac*f-a*c)/Math.sqrt(den*Math.max(1e-9,cc*f-c*c))
 }
 if(!(m>0&&cor>.45))throw Error('Слабое соответствие между ИИ и стерео. Выбери другую карту.');
 const data=new Uint8Array(factory?.data||(strict?sgm.strictData:sgm.data)),mask=new Uint8Array(n);
 const raw=measure?Float32Array.from(d):null;
 let gaps=0,changed=0,local=0,applied=0;
 for(let i=0;i<n;i++){
  if(conf[i]>=cut)continue;
  gaps++;
  const x=i%w,y=i/w|0,v=ai[i]*m+b;
  let total=0,adj=0;
  for(let r=-16;r<=16;r+=2)for(let c=-16;c<=16;c+=2){
   const j=i+r*w+c;
   if(x+c<0||x+c>=w||y+r<0||y+r>=h||conf[j]<128)continue;
   const t=m*ai[j]+b,delta=d[j]-t,q=conf[j]/255/(1+(r*r+c*c)/36)/(1+((t-v)/1.6)**2)/(1+(delta/6)**2);
   total+=q;adj+=q*delta
  }
  const z=v+adj/(total+.8);
  if(raw)raw[i]=z;
  let value;
  if(factory){
   const diff=z*6-data[i];
   if(total<.5||Math.abs(diff)>14)continue;
   value=data[i]+Math.max(-8,Math.min(8,diff*total/(total+1)))
  }else value=Math.max(0,Math.min(255,255*(z-lo)/(hi-lo)));
  mask[i]=total>=.5?255:100;
  if(total>=.5)local++;
  applied++;
  if(data[i]!==Math.round(value))changed++;
  data[i]=Math.round(value)
 }
 return {w,h,data,mask,gaps,local,applied,changed,cor,strict,raw,m,b}
}
