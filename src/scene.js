// City focus proposals. All fits use normalized image coordinates and
// relative inverse depth. No EXIF, metric camera pose or semantic labels.
function citySamples(m,pic){
 // Keep fine lateral sampling in very narrow street crops. The perspective
 // fit below uses pixel aspect in either case, independent of this stencil.
 const portrait=m.h>m.w&&m.w/m.h>=2/3,W=portrait?Math.max(24,Math.round(Math.sqrt(2400*m.w/m.h))):60
 const H=portrait?Math.round(2400/W):40,du=portrait?.15/W:.0025,dv=portrait?.15/H:.0035
 const grid=[],{width:w,height:h,data:d}=pic;
 const luma=(x,y)=>{
  const k=4*(Math.max(0,Math.min(w-1,Math.floor(x*w)))+w*Math.max(0,Math.min(h-1,Math.floor(y*h))));
  return .299*d[k]+.587*d[k+1]+.114*d[k+2]
 }
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const x=(i+.5)/W,y=(j+.5)/H,z=bilinear(m,x,y)
  let xx=0,xy=0,yy=0,total=0,vert=0,delta=0
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
   const u=x+a/(4*W),v=y+b/(4*H)
   const dx=luma(u+du,v)-luma(u-du,v),dy=luma(u,v+dv)-luma(u,v-dv)
   xx+=dx*dx;xy+=dx*dy;yy+=dy*dy
   total+=Math.min(90,Math.hypot(dx,dy))
   if(Math.abs(dx)>2.8*Math.abs(dy))vert+=Math.min(90,Math.abs(dx))
   delta+=Math.abs(bilinear(m,u,v)-z)
  }
  const corner=Math.sqrt(Math.max(0,(xx*yy-xy*xy)/(xx+yy+1))/25)
  const detail=.55*Math.min(1,total/1000)+.45*Math.min(1,corner/23)
  grid.push({x,y,z,detail,vertical:vert/850,noise:delta/25})
 }
 return {grid,luma}
}
// Deterministic consensus fit, followed by weighted least squares.
// Only a spatially extended rising surface can be called a ground estimate.
function cityGround(grid,ratio=1){
 const pool=grid.filter(t=>t.y>.43&&t.y<.98&&Math.abs(t.x-.5)<.43&&t.noise<.045)
 if(pool.length<140)return null
 let seed=191,top=0,best
 const pick=()=>pool[(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%pool.length]
 for(let trial=0;trial<176;trial++){
  const t=pick(),p=pick(),q=pick(),x=p.x-t.x,y=p.y-t.y,u=q.x-t.x,v=q.y-t.y,det=x*v-y*u
  if(Math.abs(det)<.025)continue
  const b=((p.z-t.z)*v-(q.z-t.z)*y)/det,c=((q.z-t.z)*x-(p.z-t.z)*u)/det
  if(c<.16||c>3.5||Math.abs(b)>.65*c*ratio)continue
  const a=t.z-b*t.x-c*t.y
  let score=0
  for(const r of pool){
   const d=Math.abs(a+b*r.x+c*r.y-r.z)
   if(d<.047)score+=(1-d/.047)*(.5+r.y)*(1-Math.abs(r.x-.5))
  }
  if(score>top){top=score;best={a,b,c}}
 }
 if(!best)return null
 let {a,b,c}=best
 for(let k=0;k<3;k++){
  let n=0,X=0,Y=0,Z=0,U=0,V=0,T=0,L=0,M=0
  for(const p of pool){
   const {x,y,z}=p,d=(a+b*x+c*y-z)/.044
   if(Math.abs(d)>=1)continue
   const w=(1-d*d)**2
   n+=w;X+=w*x;Y+=w*y;Z+=w*z;U+=w*x*x;V+=w*y*y;T+=w*x*y;L+=w*x*z;M+=w*y*z
  }
  if(n<65)return null
  U-=X*X/n;V-=Y*Y/n;T-=X*Y/n;L-=X*Z/n;M-=Y*Z/n
  const det=U*V-T*T
  if(det<1e-6)return null
  b=(L*V-M*T)/det;c=(M*U-L*T)/det;a=(Z-b*X-c*Y)/n
 }
 const support=pool.filter(p=>Math.abs(a+b*p.x+c*p.y-p.z)<.04)
 const span=k=>Math.max(...support.map(p=>p[k]))-Math.min(...support.map(p=>p[k]))
 if(c<.15||Math.abs(b)>.7*c*ratio||support.length<160||span('x')<.38||span('y')<.27)return null
 return {a,b,c,coverage:support.length/pool.length}
}
// A restricted Hough transform for oblique edges. Opposing families must
// converge above their observed supports. Spurious single edges cannot vote
// for a vanishing point on their own.
function cityConvergence(luma,ground,map){
 if(!ground)return null
 const ratio=Math.min(1,map.w/map.h)
 const w=ratio<1?Math.max(72,Math.round(Math.sqrt(24576*ratio))):192,h=Math.round(24576/w),edges=[]
 // Slopes dx/dy in normalised coordinates grow on a narrow canvas.
 const factor=1/Math.max(.25,ratio),bins=2*Math.ceil(320*factor)
 for(let j=2;j<h-2;j++)for(let i=2;i<w-2;i++){
  const x=i/w,y=j/h
  const dx=luma(x+1/w,y)-luma(x-1/w,y),dy=luma(x,y+1/h)-luma(x,y-1/h)
  if(Math.hypot(dx,dy)<30||Math.abs(dx)<8)continue
  if(Math.abs(ground.a+ground.b*x+ground.c*y-bilinear(map,x,y))>.13)continue
  edges.push({x,y,m:-dy*h/(dx*w)})
 }
 const lines=[]
 for(const sign of [-1,1])for(let it=0;it<53;it++){
  const m=sign*(.14+it*.045)*factor,votes=new Float32Array(bins),lo=new Float32Array(bins).fill(1),hi=new Float32Array(bins),rows=new Int32Array(bins)
  for(const p of edges){
   if(p.y<.35||Math.abs(p.m-m)>.13*factor+.25*Math.abs(m))continue
   const bin=Math.round(bins/2+160*(p.x-m*p.y))
   if(bin<0||bin>=bins)continue
   votes[bin]++;rows[bin]|=1<<(p.y*32|0);lo[bin]=Math.min(lo[bin],p.y);hi[bin]=Math.max(hi[bin],p.y)
  }
  for(let k=1;k<bins-1;k++){
   let runs=0,n=rows[k]
   while(n){runs++;n&=n-1}
   if(runs<5||votes[k]<8||votes[k]<votes[k-1]||votes[k]<votes[k+1]||hi[k]-lo[k]<.12)continue
   lines.push({m,b:(k-bins/2)/160,lo:lo[k],hi:hi[k],w:votes[k]+.35*(votes[k-1]+votes[k+1])})
  }
 }
 const list=[]
 for(const p of lines.sort((a,b)=>b.w-a.w)){
  if(!list.some(q=>Math.abs(q.m-p.m)<.14*factor&&Math.abs(q.b-p.b+.65*(q.m-p.m))<.04))list.push(p)
  if(list.length>=32)break
 }
 let best=null,score=0
 for(const p of list)for(const q of list){
  if(p.m>0||q.m<0)continue
  const y=(q.b-p.b)/(p.m-q.m),x=p.b+p.m*y
  if(x<.05||x>.95||y<-.42||y>.6)continue
  const group=list.filter(r=>r.lo>y-.065&&r.hi>y+.17&&Math.abs(r.b+r.m*y-x)/Math.hypot(1,r.m*ratio)<.034)
  const left=group.filter(r=>r.m<0).length
  if(!left||left===group.length||group.length<3||group.every(r=>r.w<18)||group.every(r=>r.m<0||r.w<13)||group.every(r=>r.m>0||r.w<13))continue
  const weight=group.reduce((s,p)=>s+p.w,0)
  if(weight>score){score=weight;best={x,y,lines:group.slice(0,6)}}
 }
 return best
}
function cityFocus(m,pic,s,anchor=null){
 const {grid,luma}=citySamples(m,pic)
 const ratio=Math.min(1,m.w/m.h),ground=cityGround(grid,ratio),vp=cityConvergence(luma,ground,m)
 const sorted=grid.map(p=>p.z).sort((a,b)=>a-b),span=sorted.at(-49)-sorted[48]
 if(span<.065||grid.reduce((v,t)=>v+t.detail,0)<20)return {problem:'Мало перепадов глубины. Попробуй другую карту или поставь фокус вручную.'}
 const road=p=>ground?Math.abs(p.z-ground.a-ground.b*p.x-ground.c*p.y):1
 for(const t of grid){
  const center=Math.exp(-5*(t.x-.5)**2-8*(t.y-.54)**2)
  // Small textured patches standing just above the ground plane are
  // plausible subjects. This is a geometric cue, not an object detector.
  const diff=ground?t.z-(ground.a+ground.b*t.x+ground.c*t.y):0
  const raised=ground?Math.exp(-((diff-.045)**2)/.004):1
  t.object=raised*t.detail*Math.exp(-25*t.noise)*(.65+.35*center)
  t.salience=(.15+t.detail)*center*Math.exp(-17*t.noise)
  t.subject=t.salience*(.16+.84*raised)
  t.wall=(.22+t.detail+1.7*t.vertical)*Math.exp(-18*t.noise-3*(t.y-.45)**2)
 }
 const targets=key=>{
  if(anchor)return [{x:anchor[0],y:anchor[1],z:median(m,...anchor)}]
  const points=[]
  for(const p of grid.slice().sort((a,b)=>b[key]-a[key])){
   if(p.x<.11||p.x>.89||p.y<.19||p.y>.86||p.z<=sorted[48]||p.z>=sorted.at(-49))continue
   if(points.every(t=>Math.hypot((t.x-p.x)*ratio,t.y-p.y)>.094*Math.sqrt(ratio)))points.push(p)
   if(points.length===10)break
  }
  return points
 }
 const subjects=targets('subject'),walls=targets('wall')
 const options={},state={...s,mini:true,dual:false,active:'A'}
 const baseline=tuneScale({...state,A:{pos:anchor||[.5,.5],sx:0,sy:0,shift:0}},m)
 // Screen candidates with one optical gain. Refine only finalists with
 // the actual aperture, calibration, scale cap and thin lens solver.
 function score(key,p,sx,sy,bonus=0){
  if(Math.max(Math.abs(sx),Math.abs(sy))>3)return
  const A={pos:[p.x,p.y],sx:100*sx,sy:100*sy,shift:0}
  const model=miniOptics({...state,scale:baseline,A},m)
  if(model.A.approx||model.A.angle>15||model.A.at<=0)return
  let mass=0,sharp=0,interest=0,near=0,far=0,details=0,local=0,nd=0
  for(const t of grid){
   const r=model.raw(t.x,t.y,t.z),d=Math.abs(r),k=1/(1+(d/.85)**2)
   if(isSharp(d))sharp++
   if(r>1.5)near++;if(r< -1.5)far++
   const dx=t.x-p.x,dy=t.y-p.y
   if(dx*dx*ratio*ratio+dy*dy<.006*ratio){local+=k;nd++}
   mass+=k;details+=k*t.detail
   interest+=k*(key==='wall'?t.wall:key==='road' ? .9*t.object+.1*t.salience:.65*t.object+.35*t.salience)
  }
  if(!mass||!nd)return
  const share=sharp/grid.length,balance=Math.min(1,Math.min(near,far)/400)
  // Compare the defocus gradient with the estimated ground gradient
  // in square sensor units, independent of the orientation of the phone.
  const aspect=m.h/m.w,dx=ground?(ground.b-sx)*aspect:0,dy=ground?ground.c-sy:0
  const alignment=ground?(dx*ground.b*aspect+dy*ground.c)/(1e-9+Math.hypot(dx,dy)*Math.hypot(ground.b*aspect,ground.c)):1
  if(key==='road'&&alignment<.8)return
  const score=(key==='wall' ? .5:1)*(1.65*interest/mass+.0012*interest)+.06*details/mass+.15*local/nd+.1*balance-.18*(1-alignment)
   -1.15*Math.abs(share-.092)-.16*Math.hypot(sx,sy)+bonus
  ;(options[key]??=[]).push({key,A,score})
 }
 for(const p of subjects){
  const t=p.subject||0
  score('subject',p,0,0,.2*t)
  if(!ground||road(p)>.135)continue
  // Project the ground gradient onto the receding street axis in sensor
  // coordinates. Partial tilt keeps the far end of the street defocused.
  const dx=vp?p.x-vp.x:ground.b*(m.h/m.w)**2,dy=vp?p.y-vp.y:ground.c
  const den=dx*dx*m.w*m.w+dy*dy*m.h*m.h
  if(den<.00001||vp&&dy<.09)continue
  const k=(ground.b*dx+ground.c*dy)/den
  const u=k*dx*m.w*m.w,v=k*dy*m.h*m.h
  for(const f of [.22,.45,.68])score('road',p,u*f,v*f,.2*t)
  // Also evaluate a weak tilt across the street. This retains the depth
  // progression of the ground instead of putting the entire road in focus.
  for(const f of [-.18,.18])score('road',p,ground.c*f*ratio,ground.c*.13-ground.b*f/ratio,.2*t)
 }
 for(const p of walls){
  const {x,y}=p
  const fit=suggest(m,[x-.19,y-.22,x+.19,y+.22],[x,y])
  const {sx,sy}=fit.p
  if(fit.ratio<.2||Math.abs(sx)<7*ratio||Math.abs(sy)*ratio>Math.abs(sx)*1.35)continue
  const support=grid.filter(t=>Math.abs(t.x-x)<.18&&Math.abs(t.y-y)<.21&&Math.abs(t.z-p.z-(t.x-x)*sx*.01-(t.y-y)*sy*.01)<.04)
  if(support.length<110||support.reduce((n,t)=>n+t.vertical,0)<7||ground&&support.filter(t=>road(t)>.08).length<support.length*.6)continue
  score('wall',p,sx/100,sy/100,.001*support.length)
 }
 function refineChoice(c){
  const cfg={...state,A:c.A}
  cfg.scale=tuneScale(cfg,m)
  const stats=miniStats(cfg,m),lens=miniOptics(cfg,m)
  if(stats.approx||stats.clip>.04||lens.A.angle>15||lens.A.at<=0||stats.p85<.75)return null
  return {...c,scale:cfg.scale,angle:lens.A.angle,stats}
 }
 const variants=[]
 for(const list of Object.values(options)){
  // Retuning scale may push an otherwise valid tilt beyond the limit.
  // Try the next geometry before giving up on the whole family.
  for(const c of list.sort((a,b)=>b.score-a.score)){
   const v=refineChoice(c)
   if(!v)continue
   variants.push(v)
   break
  }
 }
 if(!variants.length)return {problem:'Нет устойчивой плоскости при этой оптике. Попробуй другую точку или уменьши фокусное.'}
 // An architectural alternative deliberately prioritizes the surface.
 // Offer it separately from the miniature recommendation when there is ground.
 const rank=t=>t.score+(t.key==='wall'&&ground?-8:t.key==='road' ? .055:0)-Math.abs(t.stats.sharp-.095)
 variants.sort((a,b)=>rank(b)-rank(a))
 // A second depth is useful when several groups of subjects are stacked
 // vertically. Never move a user anchor and never auto-apply this backup.
 if(!anchor&&ratio<1&&options.subject){
  const lenses=variants.map(v=>miniOptics({...state,A:v.A,scale:v.scale},m))
  for(const c of options.subject){
   const p=c.A.pos,z=median(m,...p),r=lenses[0].raw(...p,z)
   if(Math.abs(r)<1.5||lenses.some(o=>Math.abs(o.raw(...p,z))<1))continue
   const v=refineChoice(c)
   if(!v)continue
   variants.push({...v,key:r>0?'nearer':'farther'})
   break
  }
 }
 return {ground,vp,variants}
}

// Tiny renders use the same optics, visibility and colour pipeline as export.
function cityPreviews(m,pic,s,anchor){
 const result=cityFocus(m,pic,s,anchor)
 if(result.problem)return result
 const w=Math.max(1,Math.round(192*m.w/Math.max(m.w,m.h))),h=Math.max(1,Math.round(192*m.h/Math.max(m.w,m.h)))
 const src=new Uint8ClampedArray(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=4*(Math.floor((j+.5)*pic.height/h)*pic.width+Math.floor((i+.5)*pic.width/w))
  for(let c=0;c<4;c++)src[4*(j*w+i)+c]=pic.data[k+c]
 }
 for(const v of result.variants){
  v.thumb={w,h,data:render(src,w,h,m,{...s,mini:true,A:v.A,dual:false,scale:v.scale})}
 }
 return result
}
