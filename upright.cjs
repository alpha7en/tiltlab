// Orientation checks on a deliberately asymmetric, textured field.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {orient,miniStats,miniOptics,render,throughTwo,solve,focusPatch,netShape,cityFocus}=Function(
 ['codec','engine','geometry','scene'].map(k=>fs.readFileSync(__dirname+'/src/'+k+'.js','utf8')).join('\n')+
 '\n'+fs.readFileSync(__dirname+'/src/net.js','utf8').split('function bilinear(')[0]+
 ';return {orient,miniStats,miniOptics,render,throughTwo,solve,focusPatch,netShape,cityFocus}')()
const tags=['123456','321654','654321','456123','142536','415263','635241','362514']
for(let i=1;i<=8;i++){
 const t=orient(Uint8Array.of(1,2,3,4,5,6),3,2,i)
 assert.equal(t.data.join(''),tags[i-1]);assert.equal(t.w,i>4?2:3)
}
const pt=([x,y])=>[1-y,x]
for(const w of [3840,4096]){
 const h=w===3840?2160:3072
 for(const limit of [364,518,770])assert.deepEqual(netShape(w,h,limit),netShape(h,w,limit).reverse())
}
for(const [w,h] of [[320,180],[320,240]]){
 const m={w,h,data:Uint8Array.from({length:w*h},(_,i)=>Math.floor(20+110*(i%w)/w+91*Math.floor(i/w)/h+(i%w>w*.7?14:0)))}
 const t=orient(m.data,w,h,6)
 const pts=[[.28,.35],[.71,.47],[.44,.79]]
 for(const [fn,n] of [[throughTwo,2],[solve,3]]){
  const a=fn(pts.slice(0,n),m),b=fn(pts.slice(0,n).map(pt),t)
  assert(Math.hypot(a.sx-b.sy,a.sy+b.sx)<1e-8)
 }
 const A={pos:pts[0],sx:16,sy:-11,shift:0}
 const s={A,B:A,mini:true,dual:false,depth:true,front:12,rear:180,aperture:2.8,focal:40,scale:32,occlusion:96,sat:0,contrast:0,warm:0,iris:'disk'}
 const r={...s,A:{...A,pos:pt(A.pos),sx:-A.sy,sy:A.sx}}
 const a=miniOptics(s,m),b=miniOptics(r,t)
 let maxRadius=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=[(x+.5)/w,(y+.5)/h],z=m.data[x+y*w]/255
  maxRadius=Math.max(maxRadius,Math.abs(a.raw(...p,z)-b.raw(...pt(p),z)))
 }
 assert(maxRadius<1e-9)
 const stats=miniStats(s,m),other=miniStats(r,t)
 assert.equal(stats.sharp,other.sharp);assert(Math.abs(stats.p85-other.p85)<1e-9)
 for(const p of pts)assert.equal(focusPatch(s,m,p).share,focusPatch(r,t,pt(p)).share)
 const pic=Uint8ClampedArray.from({length:w*h*4},(_,i)=>i%4===3?255:i*23%251)
 function turn(pic){
  const v=new Uint8ClampedArray(pic.length)
  for(let i=0;i<w*h;i++)v.set(pic.subarray(i*4,i*4+4),4*((i%w)*h+h-1-Math.floor(i/w)))
  return v
 }
 const ref=turn(render(pic,w,h,m,s)),out=render(turn(pic),h,w,t,r)
 let max=0,mean=0
 for(let i=0;i<ref.length;i++){const d=Math.abs(ref[i]-out[i]);max=Math.max(max,d);mean+=d}
 console.log(w,h,'max radius delta',maxRadius,'max code delta',max,'mean RGB',mean/(3*w*h))
 assert(max<=1)
 const g={w:h,h:w,data:Uint8Array.from({length:h*w},(_,i)=>Math.round(255*(.08+.06*(i%h)/h+.71*Math.floor(i/h)/w)))}
 const plan=cityFocus(g,{width:h,height:w,data:turn(pic)},s,pts[1])
 assert(plan.ground&&plan.variants.some(v=>v.key==='road'))
 assert(plan.variants.every(v=>v.A.pos[0]===pts[1][0]&&v.A.pos[1]===pts[1][1]))
}
console.log('EXIF 1–8, dimensions, planes, rotation, upright ground and focus lock OK')
