// Run with node optics.cjs. No model weights, network or canvas required.
const fs=require('node:fs'),assert=require('node:assert/strict')
const code=['engine','geometry'].map(k=>fs.readFileSync(__dirname+'/src/'+k+'.js','utf8')).join('\n')
const {render,linear,miniOptics,median,throughTwo,solve,plane,radiusAt,isSharp,propose,miniStats,tuneScale}=new Function(code+';return {render,linear,miniOptics,median,throughTwo,solve,plane,radiusAt,isSharp,propose,miniStats,tuneScale}')()
const close=(x,y,e=1e-9)=>assert(Math.abs(x-y)<e,x+' != '+y)
const map={w:301,h:121,data:Uint8Array.from({length:301*121},(_,i)=>12+Math.round((i%301)*.5+Math.floor(i/301)*.6))}
const pin={sx:0,sy:0,shift:0,pos:[.5,.5]}
const base={A:pin,B:pin,depth:true,active:'A',mini:true,front:12,rear:180,focal:40,scale:32,aperture:2.8,iris:'disk',sat:0,contrast:0,warm:0,occlusion:100}
const z0=median(map,.5,.5)
const dist=(s,z)=>1000/s.scale/(z/s.front+(1-z)/s.rear)
let count=0
for(const focal of [24,40,85])for(const aperture of [1.4,2.8,5.6,11])for(const scale of [1,12,48,90]){
 const s={...base,focal,aperture,scale},p=miniOptics(s,map)
 // Independent conjugate distances, then similar triangles on the image side.
 const image=z=>1/(1/focal-1/dist(s,z))
 for(let i=0;i<256;i++){
  const z=i/255,r=focal/(2*aperture)*(1-image(z0)/image(z))*1000/36
  close(p.raw(.5,.5,z),r)
  close(radiusAt(s,map)(.5,.5,z),Math.max(-42,Math.min(42,r)))
  count++
 }
 const half=miniOptics({...s,aperture:aperture*2},map)
 close(p.raw(.4,.5,.9),2*half.raw(.4,.5,.9))
 for(const v of [p.A.closest,p.A.farthest]){
  const z=(v*1000/scale-1/s.rear)/(1/s.front-1/s.rear)
  if(z>=0&&z<=1)close(Math.abs(p.raw(.5,.5,z)),.6)
 }
}
console.log('Flat lens and capped radii:',count)
const pins=[[.14,.2],[.8,.55],[.56,.82]]
for(const n of [2,3]){
 const pts=pins.slice(0,n),A=n===2?throughTwo(pts,map):solve(pts,map)
 const p=miniOptics({...base,A},map),[a,b,c]=plane(A,map)
 assert(!p.A.approx)
 for(const pt of pts)close(p.raw(...pt,median(map,...pt)),0)
 if(n===2)close(b/c,((pts[1][0]-pts[0][0])/(pts[1][1]-pts[0][1]))*(map.w/map.h)**2)
 // Reconstruct the lens axis, solve the Gaussian imaging equation along
 // that axis and intersect a marginal ray perpendicular to the tilt direction.
 const f=base.focal,sensor=p.A.t*f,theta=Math.PI*p.A.angle/180
 const phi=Math.atan2(c/map.h,b/map.w)
 const nx=Math.sin(theta)*Math.cos(phi),ny=Math.sin(theta)*Math.sin(phi),nz=Math.cos(theta)
 for(const [x,y] of [[.1,.8],[.5,.5],[.9,.1]])for(const z of [.01,.35,.81]){
  const Z=dist(base,z),X=(x-.5)*36*Z/sensor,Y=(y-.5)*36*map.h/map.w*Z/sensor
  const axial=nx*X+ny*Y+nz*Z
  const v=1/(1/f-1/axial)
  const imageZ=v*Z/axial
  const r=(1-sensor/imageZ)*f/(2*base.aperture)*1000/36
  close(p.raw(x,y,z),r)
 }
}
const tilted=miniOptics({...base,A:{...pin,sx:160}},map)
assert(tilted.raw(.01,.5,0)>0&&tilted.raw(.99,.5,1)<0)
const impossible=miniOptics({...base,focal:100,scale:90,A:{...pin,sy:290}},map)
assert(impossible.A.approx)
assert(Number.isFinite(impossible.raw(0,.1,.4)))
const B={...pin,pos:[.8,.6]},dual=miniOptics({...base,dual:true,B},map)
for(const pt of [pin.pos,B.pos])close(dual.raw(...pt,median(map,...pt)),0)
const box=[.13,.25,.85,.77],fit=aperture=>propose(map,box,null,{...base,aperture})
assert(fit(1.4).flat.inside<fit(11).flat.inside)
assert(miniStats({...base,aperture:1.4},map).sharp<miniStats({...base,aperture:11},map).sharp)
assert(isSharp(.599)&&!isSharp(.601))
const free={...base,mini:false,blur:18,fade:25,near:80,far:90,curve:100}
assert(radiusAt(free,map)(.5,.5,z0+.001)>0)
assert.equal(radiusAt(free,map)(.5,.5,z0+.05),radiusAt({...free,width:35},map)(.5,.5,z0+.05))
console.log('Tilt geometry, two and three pins, dual focus, area selection and threshold OK')
// Estimate the equivalent disk radius from the second moment in linear light.
// Pixel boundaries, 8-bit sRGB and integer disk splats introduce rounding.
let worst=0
for(const w of [640,1000,1920,3840]){
 const h=128,m={w:8,h:8,data:new Uint8Array(64).fill(192)}
 const src=new Uint8ClampedArray(w*h*4),center=(w*h+w)/2
 src.fill(255,center*4,center*4+4)
 for(const aperture of [2.8,4,5.6]){
  const s={...base,aperture,A:{...pin,shift:-36}}
  const expected=radiusAt(s,m)(.5,.5)*w/1000
  const out=render(src,w,h,m,s)
  let energy=0,second=0,mx=0,my=0
  for(let i=0;i<w*h;i++){
   const k=linear[out[4*i]],x=i%w-w/2,y=Math.floor(i/w)-h/2
   energy+=k;second+=k*(x*x+y*y);mx+=k*x;my+=k*y
  }
  close(mx,0,.01);close(my,0,.01)
  const actual=Math.sqrt(2*second/energy)
  worst=Math.max(worst,Math.abs(actual-expected))
  close(actual,expected,.25)
 }
}
console.log('12 rendered point sources, worst equivalent radius error (pixels):',worst)
// Complementary test: integrate a circular aperture crossing an opaque edge.
const w=1000,h=120,n=w*h,edge=w/2
const src=new Uint8ClampedArray(4*n),step={w,h,data:new Uint8Array(n)}
for(let i=0;i<n;i++){
 const near=i%w<edge
 step.data[i]=near?255:0;src.fill(near?0:255,4*i,4*i+3);src[4*i+3]=255
}
const A={...pin,pos:[.8,.5]}
let errors=[]
for(const aperture of [2,2.8,4,5.6,8]){
 const s={...base,A,scale:22,aperture,reveal:100}
 const R=miniOptics(s,step).raw(.5,.5,1)
 const out=render(src,w,h,step,s)
 let total=0
 for(let x=-Math.floor(R);x<Math.floor(R);x++){
  const t=(x+.5)/R
  const ref=.5+(Math.asin(t)+t*Math.sqrt(1-t*t))/Math.PI
  total+=Math.abs(ref-linear[out[4*(60*w+edge+x)]])
 }
 const mae=total/(2*Math.floor(R))
 assert(mae<.004)
 errors.push(+mae.toFixed(5))
}
console.log('Opaque edge MAE, linear light:',errors)
