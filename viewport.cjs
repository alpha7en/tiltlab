const fs=require('node:fs'),assert=require('node:assert/strict')
const {windowAt,imagePoint,screenPoint}=Function(fs.readFileSync('src/viewport.js','utf8')+';return {windowAt,imagePoint,screenPoint}')()
let count=0
for(const k of [.01,1,1.2,2,3.69,4,7,8,20]){
 for(let i=0;i<=20;i++)for(let j=0;j<=20;j++){
  const point=[i/20,j/20],v=windowAt(k,point,[.5,.5])
  assert(v.scale>=1&&v.scale<=8)
  assert(v.x<=0&&v.x+v.scale>=1&&v.y<=0&&v.y+v.scale>=1)
  const inside=screenPoint(point,v)
  assert(inside.every(a=>a>=0&&a<=1))
  for(const p of [point,[0,0],[1,1],[.17,.86]]){
   const [x,y]=screenPoint(imagePoint(p,v),v)
   assert(Math.abs(p[0]-x)<1e-12&&Math.abs(p[1]-y)<1e-12)
   count++
  }
  const fixed=screenPoint(point,windowAt(k,point,point))
  assert(fixed.every((x,axis)=>Math.abs(x-point[axis])<1e-12))
 }
}
console.log(count,'viewport round trips OK')
