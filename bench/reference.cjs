// Offline convergence check for the procedural street; no network or photo files.
const fs=require('node:fs'),assert=require('node:assert/strict')
const code=['engine','street'].map(k=>fs.readFileSync(__dirname+'/../src/'+k+'.js','utf8')).join('\n')
const {streetStudy,linear}=Function(code+';return {streetStudy,linear}')()
const map=streetStudy('reference',0),interactive=streetStudy('reference',1)
const reference=streetStudy('reference',1,576,256)
function compare(a,b){
 const diff=[],n=a.w*a.h
 let total=0,energy=0
 for(let i=0;i<4*n;i+=4){
  let d=0
  for(let c=0;c<3;c++){
   const u=a.out[i+c],v=b.out[i+c]
   d+=Math.abs(u-v)/3;energy+=Math.abs(linear[u]-linear[v])/3
  }
  diff.push(d);total+=d
 }
 diff.sort((a,b)=>a-b)
 return {mae8bit:total/n,p95:diff[Math.floor(.95*n)],p99:diff[Math.floor(.99*n)],linearMAE:energy/n}
}
const approx=compare(map,reference),preview=compare(interactive,reference)
console.log('Single map vs 256 rays',approx)
console.log('32 vs 256 rays',preview)
assert(preview.linearMAE<approx.linearMAE)
assert(approx.linearMAE<.04)
const low=streetStudy('height',1.6,320,8),high=streetStudy('height',24,320,8)
assert(low.horizon>.4&&low.horizon<.42&&high.horizon<0)
assert(Math.abs(Math.cos(high.depression*Math.PI/180)*high.D-34)<1e-8)
assert(compare(streetStudy('sun',.5),streetStudy('sun',21)).mae8bit>.15)
console.log('Projection and penumbra OK')
