// Deterministic ground, rejection, orientation, locked focus and colour.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {cityFocus,cityGround,plane,median,miniOptics,render}=new Function(
 ['engine','geometry','scene'].map(k=>fs.readFileSync(__dirname+'/src/'+k+'.js','utf8')).join('\n')+
 ';return {cityFocus,cityGround,plane,median,miniOptics,render}')()
const w=320,h=240,anchor=[.52,.59]
const A={sx:0,sy:0,shift:0,pos:[.5,.5]}
const s={A,B:A,mini:true,dual:false,depth:true,front:12,rear:180,aperture:2.8,focal:40,scale:32,occlusion:96,sat:0,contrast:0,warm:0,iris:'disk'}
const grid=Array.from({length:2400},(_,i)=>{
 const x=(i%60+.5)/60,y=(Math.floor(i/60)+.5)/40
 return {x,y,noise:0,z:i%5===0?.95:.08+.11*x+.71*y}
})
const g=cityGround(grid)
assert(Math.abs(g.b-.11)<.001&&Math.abs(g.c-.71)<.001)
assert.equal(cityGround(grid.map(t=>({...t,z:1-t.z}))),null)
const m={w,h,data:Uint8Array.from({length:w*h},(_,i)=>Math.round(255*(.08+.11*(i%w)/w+.71*Math.floor(i/w)/h)))}
const pic={width:w,height:h,data:Uint8ClampedArray.from({length:4*w*h},(_,i)=>i%4===3?255:(Math.floor(i/4)*37%199)+10)}
assert(cityFocus({...m,data:new Uint8Array(w*h)},pic,s).problem)
assert(cityFocus(m,{...pic,data:new Uint8Array(w*h*4)},s).problem)
const plan=cityFocus(m,pic,s,anchor)
assert.deepEqual(plan,cityFocus(m,pic,s,anchor))
assert(plan.ground&&plan.variants.some(t=>t.key==='road'))
for(const t of plan.variants){
 assert.deepEqual(t.A.pos,anchor)
 const lens=miniOptics({...s,A:t.A,scale:t.scale},m)
 assert(!lens.A.approx&&lens.A.angle<=15)
 assert(Math.abs(lens.raw(...anchor,median(m,...anchor)))<1e-9)
 if(t.key==='road'){
  const [,b,c]=plane(t.A,m),{b:u,c:v}=plan.ground,x=(u-b)*h/w,y=v-c
  assert((x*u*h/w+y*v)/(Math.hypot(x,y)*Math.hypot(u*h/w,v))>=.8)
 }
}
const src=Uint8ClampedArray.of(150,106,90,255,128,128,128,255)
const color=(paint,chromaOnly=false)=>render(src,2,1,null,{...s,depth:false,paint,chromaOnly})
assert.deepEqual(color(0),src)
const vivid=color(65,true),toned=color(65)
assert(vivid[0]-vivid[2]>src[0]-src[2]&&vivid[4]===128)
assert(toned[4]<128&&toned[4]===toned[5]&&toned[4]===toned[6])
console.log('City and colour tests OK')
