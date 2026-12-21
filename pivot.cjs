const fs=require('node:fs'),assert=require('node:assert/strict')
const {pivotAt,pivotBasis,pivotFit,pivotReport,pivotExclude,pivotAxis,plane,caseOptics,focusCases,focusCasePlane}=Function(
 ['engine','geometry','pivot'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+
 ';return {pivotAt,pivotBasis,pivotFit,pivotReport,pivotExclude,pivotAxis,plane,caseOptics,focusCases,focusCasePlane}')()
const s={focal:40,aperture:2.8,front:12,rear:180,scale:28}
const near=(x,y,tol=1e-8)=>assert(Math.abs(x-y)<tol,x+' vs '+y)
const pins=[[.14,.71],[.55,.48],[.38,.19]]
for(const [w,h] of [[160,90],[90,160],[99,99]]){
 const m={w,h,data:Uint8Array.from({length:w*h},(_,i)=>Math.round(70+52*(i%w)/w+84*Math.floor(i/w)/h))}
 const b=pivotBasis(m,pins)
 for(let i=-120;i<=120;i++){
  const t=i/100,p=pivotAt(m,pins,t),r=pivotReport(m,s,p)
  near(b.project(p),t)
  near(r.r(pins[0]),0);near(r.r(pins[1]),0)
  const q=pivotAt(m,[pins[1],pins[0],pins[2]],-t)
  plane(p,m).forEach((v,k)=>near(v,plane(q,m)[k]))
 }
 const fit=pivotFit(m,pins)
 for(const pt of pins)near(pivotReport(m,s,fit).r(pt),0)
 for(const axis of [0,1]){
  const p=pivotAxis(m,pins,axis)
  near(axis?p.sx:p.sy,0)
  near(pivotReport(m,s,p).r(pins[1]),0)
 }
 m.data.fill(128)
 near(pivotReport(m,s,pivotAt(m,pins,0)).angle,0)
 assert.throws(()=>pivotExclude(m,s,[[.2,.5],[.7,.5],[.4,.5]]),/отделить/)
 assert.throws(()=>pivotAt(m,[pins[0],pins[0]],0),/Разнеси/)
 assert.throws(()=>pivotAxis(m,[[.3,.1],[.3,.8]],0),/оси/)
}
console.log('723 orientations OK, fits, axis constraints and impossible cases OK')
// Optional real-scene checks using the packaged PNGs via Python / Pillow.
if(process.argv.includes('--scenes')){
 const {execFileSync}=require('node:child_process')
 const maps={}
 for(const scene of ['prague','tokyo']){
  const data=execFileSync('python3',['-c',`
from PIL import Image
import base64,io,re,sys
s=open('index.html',encoding='utf8').read()
png=re.search('id="'+sys.argv[1]+'Map" type="text/plain">(.*?)</script>',s)[1]
sys.stdout.buffer.write(Image.open(io.BytesIO(base64.b64decode(png))).convert('L').tobytes())
`,scene])
  const h=scene==='prague'?840:630
  assert.equal(data.length,1120*h)
  maps[scene]={w:1120,h,data}
 }
 const expected={avenue:[1.58,.53,2.06],windows:[1.14,.46,0],zebra:[1.53,.75,0],cars:[.40,0,4.01],scale:[.69,3.49,.69]}
 for(const item of focusCases){
  const m=item.scene==='crossing'?maps.tokyo:maps.prague,opt={...s,scale:item.scale}
  for(let i=0;i<3;i++){
   Object.assign(opt,caseOptics(item,i))
   const p=focusCasePlane(item,i,m,opt),r=pivotReport(m,opt,p)
   assert(r.valid)
   const [a,b,c]=p.pins.map(r.r)
   near(a,0);near(c,expected[item.id][i],.01)
   if(item.id==='scale'){near(b,i?3.30:.65,.01);near(r.lens.angle,i===2?3.14:0,.01);continue}
   if(item.id==='cars'||(i&&!(i===2&&item.id==='avenue')))near(b,0)
   if(item.id==='cars'&&i===2){
    near(r.lens.angle,7.72,.01);near(r.angle,74.02,.01)
    const q=pivotExclude(m,opt,p.pins,2)
    near(pivotReport(m,opt,q).r(p.pins[2]),2,.05)
   }
  }
 }
 console.log('All 15 Prague and Tokyo variants OK')
}
