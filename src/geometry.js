function quantile(arr,q){
 const a=arr.slice().sort((a,b)=>a-b);
 return a[Math.floor((a.length-1)*q)]||0
}
function throughTwo(pts,m){
 const [[x,y],[u,v]]=pts,dx=u-x,dy=v-y,n=dx*dx+dy*dy;
 if(n<.001)throw Error('Разнеси точки дальше');
 const g=(median(m,u,v)-median(m,x,y))/n;
 if(Math.max(Math.abs(g*dx),Math.abs(g*dy))>3)throw Error('Слишком резкий наклон');
 return {pos:[x,y],shift:0,sx:g*dx*100,sy:g*dy*100}
}
// Robust local fit in the space of image coordinates and relative proximity.
// Only data near the chosen depth are allowed to vote. Regularization pulls
// the slopes toward zero if an edge or a long, narrow region is selected.
function suggest(m,box,anchor=null){
 const [x0,y0,x1,y1]=box,rx=Math.max(.005,x1-x0),ry=Math.max(.005,y1-y0);
 const [x,y]=anchor||[(x0+x1)/2,(y0+y1)/2];
 const points=[],core=[];
 for(let j=0;j<31;j++)for(let i=0;i<31;i++){
  const u=x0+rx*(i+.5)/31,v=y0+ry*(j+.5)/31;
  if(u<0||u>1||v<0||v>1)continue;
  const z=sample(m,u,v),r=((u-x)/rx)**2+((v-y)/ry)**2;
  if(r<.044)core.push(z);
  points.push([u-x,v-y,z,Math.exp(-5*r)])
 }
 const center=median(m,x,y),seed=anchor?center:quantile(core,.56);
 const sigma=Math.max(.024,Math.min(.11,quantile(core.map(z=>Math.abs(z-seed)),.6)*3.5+.013));
 let hi=seed,b=0,c=0;
 for(let iter=0;iter<5;iter++){
  let sum=0,X=0,Y=0,Z=0,XX=0,YY=0,XY=0,XZ=0,YZ=0;
  for(const [u,v,z,base] of points){
   let d=z-hi-b*u-c*v;
   let w=base/(1+(d/sigma)**2)**2;
   sum+=w;X+=u*w;Y+=v*w;Z+=z*w;XX+=u*u*w;YY+=v*v*w;XY+=u*v*w;XZ+=u*z*w;YZ+=v*z*w
  }
  if(sum<.001)break;
  XX+=sum*.00008-X*X/sum;YY+=sum*.00008-Y*Y/sum;XY-=X*Y/sum;XZ-=X*Z/sum;YZ-=Y*Z/sum;
  let det=XX*YY-XY*XY;
  if(det<1e-12)break;
  b=Math.max(-1.5,Math.min(1.5,(XZ*YY-YZ*XY)/det));c=Math.max(-1.5,Math.min(1.5,(YZ*XX-XZ*XY)/det));
  hi=anchor?center:(Z-b*X-c*Y)/sum
 }
 const residual=points.filter(([u,v,z])=>Math.abs(z-seed)<sigma*2).map(([u,v,z])=>Math.abs(z-hi-b*u-c*v));
 const width=Math.max(.6,Math.min(5,Math.round(1000*quantile(residual,.83))/10));
 return {p:{pos:[x,y],sx:100*b,sy:100*c,shift:(hi-center)*100},width,ratio:residual.length/Math.max(1,points.length)}
}
function chooseOptics(m,s){
 let all=[],front=[],back=[];
 const [a,b,c]=plane(s[s.active],m);
 for(let j=0;j<60;j++)for(let i=0;i<80;i++){
  let x=(i+.5)/80,y=(j+.5)/60,d=sample(m,x,y)-a-b*x-c*y;
  if(Math.abs(d)>s.width*.01){all.push(Math.abs(d));(d>0?front:back).push(Math.abs(d))}
 }
 let fade=Math.max(4,Math.min(95,Math.round(quantile(all,.88)*100)));
 let near=front.length?Math.min(95,Math.max(50,Math.round(62+28*quantile(front,.7)/(.01*fade)))):82;
 return {near,far:76,blur:14,aperture:2.8,curve:125,fade,occlusion:96}
}
function propose(m,box,anchor=null){
 const fit=suggest(m,box,anchor),pos=fit.p.pos;
 const flat={pos,sx:0,sy:0,shift:0},[x,y]=pos;
 const [l,t,r,d]=box;
 function evaluate(p){
  const [a,b,c]=plane(p,m);let hit=0,nt=0,bg=0,nf=0;
  for(let j=0;j<31;j++)for(let i=0;i<31;i++){
   const u=l+(r-l)*(.15+.7*(i+.5)/31),v=t+(d-t)*(.15+.7*(j+.5)/31);
   if(u<0||u>1||v<0||v>1)continue;
   nt++;if(Math.abs(sample(m,u,v)-a-b*u-c*v)<=.015)hit++
  }
  for(let i=0;i<96;i++)for(let j=0;j<64;j++){
   const u=(i+.5)/96,v=(j+.5)/64;if(u>=l&&u<=r&&v>=t&&v<=d)continue;
   nf++;if(Math.abs(sample(m,u,v)-a-b*u-c*v)<=.015)bg++
  }
  const inside=hit/Math.max(1,nt),outside=bg/Math.max(1,nf);
  return {p,inside,outside,score:inside-.65*outside-.025*Math.hypot(b,c)}
 }
 let f=evaluate(flat),g=evaluate(fit.p);
 const use=g.score>f.score+.01&&fit.ratio>.18;
 return {flat:f,tilt:g,best:use?g:f,box,width:fit.width,ratio:fit.ratio}
}
