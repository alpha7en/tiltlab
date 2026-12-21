// Each rectangle has equal total weight by default, regardless of its area.
// Points use the same robust depth as the 2/3 anchor tools. Rectangles
// deliberately keep edges and outliers to expose depth discontinuities.
const zoneTarget=3
function zoneSample(m,z){
 const [a,b,c,d]=z.box,out=[]
 if(a===c&&b===d)return [[a,b,median(m,a,b)]]
 for(let j=0;j<11;j++)for(let i=0;i<11;i++){
  const x=a+(c-a)*(i+.5)/11,y=b+(d-b)*(j+.5)/11
  out.push([x,y,bilinear(m,x,y)])
 }
 return out
}
function zoneReport(m,s){
 const model=miniOptics(s,m)
 return s.zones.map(z=>{
  const radii=zoneSample(m,z).map(pt=>Math.abs(model.raw(...pt))).sort((a,b)=>a-b)
  const good=radii.filter(r=>z.blur?r>=zoneTarget:isSharp(r)).length
  return {hit:good/radii.length,p90:radii[Math.floor(.9*radii.length)],mid:radii[radii.length>>1]}
 })
}
function fitZones(m,s,allowTilt=true){
 if(!s.mini||s.dual)throw Error('Для подбора включи «Миниатюру» и оставь одну плоскость.')
 const zones=s.zones||[]
 if(!zones.some(z=>!z.blur))throw Error('Нужна хотя бы одна резкая область.')
 const samples=zones.map(z=>({...z,pts:zoneSample(m,z)}))
 // Weighted least-squares plane in inverse depth, centred on sharp samples.
 let X=0,Y=0,Z=0,W=0
 function foreground(f){
  for(const z of samples)if(!z.blur)for(const [x,y,d] of z.pts)f(x,y,d,z.weight/z.pts.length)
 }
 foreground((x,y,d,w)=>{X+=x*w;Y+=y*w;Z+=d*w;W+=w})
 X/=W;Y/=W;Z/=W
 let xx=.000001,yy=.000001,xy=0,xz=0,yz=0
 foreground((x,y,d,w)=>{
  x-=X;y-=Y;d-=Z
  xx+=x*x*w;yy+=y*y*w;xy+=x*y*w;xz+=x*d*w;yz+=y*d*w
 })
 const det=xx*yy-xy*xy
 const a=(xz*yy-yz*xy)/det,b=(yz*xx-xz*xy)/det
 const center=median(m,X,Y),pos=[X,Y]
 // Refine against the actual lens, with a one-sided penalty on the background.
 // Keep aperture, camera and model scale fixed for a fair flat/tilted comparison.
 const total=samples.reduce((v,z)=>v+z.weight,0)
 function evaluate(q){
  const [c,u,v]=q
  if(!(c>=0&&c<=1&&Math.abs(u)<=3&&Math.abs(v)<=3))return null
  const A={pos,shift:(c-center)*100,sx:u*100,sy:v*100}
  const lens=miniOptics({...s,A},m).A
  if(lens.approx||lens.at<=0||lens.angle>15)return null
  let loss=0
  for(const z of samples){
   let error=0
   for(const [x,y,d] of z.pts){
    const r=Math.abs(lens.raw(x,y,d))
    // Guard against the finite search step. Evaluate reported hits at the exact threshold.
    const e=z.blur?Math.max(0,1-r/(zoneTarget+.01)):r/SHARP_RADIUS
    // Linear term keeps the tilt penalty from stopping just short of the goal.
    error+=z.blur?e*(e+.12):Math.log1p(e*e)
   }
   loss+=z.weight*error/z.pts.length
  }
  return {q,A,angle:lens.angle,loss:loss/total+.02*(lens.angle/15)**2}
 }
 function refine(seed,tilt){
  let best=seed
  for(let step=.5;step>=.00024;step/=2){
   for(let pass=0;pass<5;pass++){
    const prev=best
    for(let j=0;j<(tilt?3:1);j++)for(const sign of [-1,1]){
     const q=best.q.slice()
     q[j]+=sign*step*(j?1:.25)
     const t=evaluate(q)
     if(t&&t.loss<best.loss)best=t
    }
    if(prev===best)break
   }
  }
  return best
 }
 const flat=evaluate([Z,0,0])
 if(!flat)throw Error('Проверь расстояния и масштаб в оптике.')
 const candidates=[refine(flat,false)]
 if(allowTilt){
  const seeds=[candidates[0],evaluate([Z,a,b])]
  for(const seed of seeds)if(seed)candidates.push(refine(seed,true))
 }
 candidates.sort((x,y)=>x.loss-y.loss)
 const best=candidates.find(t=>miniStats({...s,A:t.A},m).clip<=.04)
 if(!best)throw Error('Размытие слишком велико. Уменьши масштабный коэффициент или прикрой диафрагму.')
 return best
}
