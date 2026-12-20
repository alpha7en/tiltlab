const fs=require('node:fs'),assert=require('node:assert/strict')
const {sceneRange,inverseMetres,miniOptics,tuneScale,render}=new Function(fs.readFileSync(__dirname+'/src/engine.js','utf8')+';return {sceneRange,inverseMetres,miniOptics,tuneScale,render}')()
const width=255,height=96,data=Uint8Array.from({length:width*height},(_,i)=>i%width+1)
const map={w:width,h:height,data},mark=(x,m)=>({pos:[(x-1)/254,.5],m})
const pt={sx:0,sy:0,shift:0,pos:mark(102).pos}
const s={anchors:[mark(204,10),mark(51,40)],front:12,rear:180,mini:true,depth:true,aperture:2.8,focal:40,scale:25,A:pt,B:pt,sat:0,warm:0,contrast:0,iris:'disk',occlusion:100}
const r=sceneRange(s,map),p=miniOptics(s,map)
assert(r.calibrated)
for(let i=1;i<=255;i++)assert(Math.abs(inverseMetres(r,i/255)-i/2040)<1e-12)
assert(Math.abs(p.raw(.1,.5,.4))<1e-10)
const expected=1000*40**2/(72*2.8)*(.0025-.00125)/(1-40*.00125)
assert(Math.abs(p.raw(.5,.5,.8)-expected)<1e-10)
for(const anchors of [[mark(15,2),mark(90,5)],[mark(50,1),mark(48,2)],[mark(60,NaN),mark(30,5)],[mark(60,10),mark(30,9)]]){
 const f=sceneRange({...s,anchors},map);assert(f.error&&!f.calibrated&&f.near===1/12)
}
assert(sceneRange(s,{...map,data:data.map(v=>255-v)}).error)
const edge={...map,data:data.map(v=>v>=204?255:0)}
assert.match(sceneRange(s,edge).error,/скачок/)
const c={...s,scale:250,focal:105,anchors:[mark(204,1),mark(51,8)]}
assert(miniOptics(c,map).K<10&&tuneScale(c,map)<=miniOptics(c,map).K)
assert(inverseMetres(sceneRange(c,map),0)===0)
const pic=Uint8ClampedArray.from({length:data.length*4},(_,i)=>i%4===3?255:(i>>2)%2*255)
const a=render(pic,width,height,map,s),b=render(pic,width,height,map,{...s,anchors:null})
assert(!Buffer.from(a).equals(Buffer.from(b)))
console.log('Synthetic optics OK, calculated radius',expected)
