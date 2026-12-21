const assert=require('node:assert/strict'),fs=require('node:fs')
const code=fs.readFileSync(__dirname+'/src/engine.js','utf8')
const {render,linear,pupilRows,addedRadius}=Function(code+';return {render,linear,pupilRows,addedRadius}')()
const plane={sx:0,sy:0,pos:[.5,.5],shift:100}
const base={depth:true,A:plane,B:plane,aperture:2.8,mini:false,blur:24,fade:20,curve:100,occlusion:100,near:100,far:100,iris:'disk',warm:0,sat:0,contrast:0}
const m={w:4,h:4,data:new Uint8Array(16)}
assert.equal(addedRadius(5,3),4);assert.equal(addedRadius(3,8),0)
function stamp(w,h,x,y,size=2){
 const src=new Uint8ClampedArray(w*h*4)
 for(let i=0;i<w*h;i++)src[i*4+3]=255
 for(let j=-size;j<=size;j++)for(let i=-size;i<=size;i++)if(x+i>=0&&x+i<w&&y+j>=0&&y+j<h)src.fill(255,4*((y+j)*w+x+i),4*((y+j)*w+x+i)+3)
 return src
}
function moment(out,w,x,y){
 let xx=0,yy=0,energy=0
 for(let i=0;i<out.length;i+=4){
  const value=linear[out[i]]
  xx+=value*(i/4%w-x)**2;yy+=value*(Math.floor(i/4/w)-y)**2;energy+=value
 }
 return {xx:xx/energy,yy:yy/energy,energy}
}
const w=801,h=401,mid=(w-1)/2
const spot=(x,y,patch)=>moment(render(stamp(w,h,x,y),w,h,m,{...base,...patch}),w,x,y)
const c=spot(mid,200,{catEye:100}),edge=spot(730,200,{catEye:100}),top=spot(mid,50,{catEye:100})
assert(Math.abs(c.xx/c.yy-1)<.01)
assert(edge.xx<.7*edge.yy&&top.yy<top.xx*.88)
console.log('cat-eye variance ratios',c.xx/c.yy,edge.xx/edge.yy,top.yy/top.xx)
for(const item of [c,edge,top])assert(Math.abs(item.energy/25-1)<.08)
let total=0
for(let n=5;n<=11;n++)for(let angle=0;angle<=90;angle+=15)for(const shift of [0,.31,.62]){
 const r=21,theta=.48,rot=angle*Math.PI/180
 const {edges,area}=pupilRows(r,'blades',n,rot,shift,theta)
 // Independent pointwise membership against the polygon's radial equation.
 let count=0
 for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
  const sector=2*Math.PI/n,phi=Math.atan2(y,x)-rot,rel=phi-Math.round(phi/sector)*sector
  const expected=Math.hypot(x,y)*Math.cos(rel)<=r*Math.cos(Math.PI/n)+1e-8&&
   [-1,1].every(k=>Math.hypot(x+k*shift*r*Math.cos(theta),y+k*shift*r*Math.sin(theta))<=r+1e-8)
  assert.equal(x>=edges[2*(y+r)]&&x<=edges[2*(y+r)+1],expected)
  count+=+expected;total++
 }
 assert.equal(count,area)
}
console.log(total,'independent pupil samples OK')
const n=360,H=160,wall=new Uint8ClampedArray(n*H*4).fill(147)
for(let i=3;i<wall.length;i+=4)wall[i]=255
for(const p of [{catEye:95},{iris:'blades',blades:7,rotation:41},{glow:75,detail:60},{inputBlur:2}]){
 const out=render(wall,n,H,m,{...base,...p})
 for(let i=0;i<out.length;i++)assert(Math.abs(out[i]-wall[i])<=1)
}
const src=stamp(n,H,180,80),neutral=render(src,n,H,m,base)
const defaults=render(src,n,H,m,{...base,glow:0,detail:0,shadow:0,inputBlur:0,haze:0,catEye:0,rotation:45,blades:7})
assert.deepEqual(defaults,neutral)
const changes=p=>render(src,n,H,m,{...base,...p}).some((x,i)=>x!==neutral[i])
for(const p of [{glow:90},{inputBlur:5},{haze:25},{iris:'blades',rotation:15,blades:5}])assert(changes(p))
const near={...m,data:new Uint8Array(16).fill(255)}
assert.deepEqual(render(src,n,H,near,{...base,haze:80}),render(src,n,H,near,base))
assert.deepEqual(render(src,n,H,null,{...base,haze:80}),render(src,n,H,null,base))
const radii=[]
for(const x of [0,1,2,4,8,16,24,100]){
 const p=stamp(n,H,x,80,1)
 const out=render(p,n,H,m,{...base,catEye:85})
 const gain=moment(out,n,x,80).energy/moment(p,n,x,80).energy
 assert(Number.isFinite(gain)&&gain>0&&gain<1.5)
 radii.push(+gain.toFixed(3))
}
console.log('edge spot flux ratios',radii)
const two={w:n,h:H,data:Uint8Array.from({length:n*H},(_,i)=>i%n<180?255:0)}
const sharp={...base,A:{...plane,shift:0,pos:[.25,.5]},catEye:80,lights:2}
for(const x of [181,182,185,190]){
 const out=render(stamp(n,H,x,80,1),n,H,two,sharp)
 for(let i=0;i<n*H;i++)if(i%n<180)assert.equal(out[i*4],0,'light leaking through occluder')
}
console.log('uniform fields, neutral controls, haze, occlusion OK')
if(process.argv.includes('--4k')){
 const W=3840,T=2160
 const pic=new Uint8ClampedArray(W*T*4)
 for(let i=0;i<W*T;i++){pic[4*i]=i%W%256;pic[i*4+1]=((i/W)|0)%256;pic[4*i+2]=100;pic[i*4+3]=255}
 const state={...base,blur:9,glow:45,catEye:72,iris:'blades',blades:9,rotation:12,detail:-10,haze:8,shadow:25,inputBlur:1}
 const main=render(pic,W,T,m,state)
 const small=Function(code.replace('44*1024*1024','6*1024*1024')+';return render')()(pic,W,T,m,state)
 let max=0,changed=0
 for(let i=0;i<main.length;i++){const d=Math.abs(main[i]-small[i]);max=Math.max(max,d);changed+=+(d>0)}
 console.log('4K tile comparison max diff',max,'changed %',100*changed/main.length)
 assert(max<=1)
}
