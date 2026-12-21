// Usage: node bench/effects.cjs /path/to/vis (448px raw depth and RGBA from infer.mjs).
// No pictures or per-image responses leave this machine.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const code=fs.readFileSync(__dirname+'/../src/engine.js','utf8')
const {render}=Function(code+';return {render}')()
const rows=[...require('./dev.json'),...require('./test.json')]
const modes={
 atmosphere:{haze:32},texture:{shadow:35,detail:-52},
 optics:{catEye:90,iris:'blades',blades:8,rotation:15},
 lights:{glow:85,lights:1.25},compensation:{inputBlur:2}
}
const scores=Object.fromEntries(Object.keys(modes).map(k=>[k,[]]))
const start=performance.now()
let count=0
for(const row of rows){
 const file=path.join(process.argv[2],row.name),w=448
 const src=fs.readFileSync(file+'.rgba'),data=fs.readFileSync(file+'.raw'),h=data.length/w
 assert.equal(src.length,w*h*4)
 const m={w,h,data}
 const state={mini:true,A:row.A,scale:row.scale,depth:true,focal:40,aperture:2.8,front:12,rear:180,iris:'disk',occlusion:96,sat:5,contrast:2,warm:0}
 const base=render(src,w,h,m,state)
 for(const [key,patch] of Object.entries(modes)){
  const out=render(src,w,h,m,{...state,...patch})
  let change=0,clipped=0
  for(let i=0;i<out.length;i+=4){
   assert.equal(out[i+3],255)
   for(let j=i;j<i+3;j++){
    change+=Math.abs(out[j]-base[j])
    clipped+=+(out[j]===255&&base[j]<255)
   }
  }
  scores[key].push([change/(w*h*3),clipped/(w*h*3)])
 }
 if(++count%100===0)console.log('frames',count)
}
function median(a){a.sort((x,y)=>x-y);return +a[Math.floor(a.length/2)].toFixed(5)}
for(const [key,vals] of Object.entries(scores))console.log(key,JSON.stringify({changed:vals.filter(v=>v[0]>0).length,medianAbsoluteDelta:median(vals.map(v=>v[0])),medianNewWhitePct:median(vals.map(v=>100*v[1]))}))
console.log(count,'frames',Math.round(performance.now()-start),'ms')
