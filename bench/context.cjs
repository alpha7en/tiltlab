// Test stability of relative ordering when the same scene is reframed.
// The landscape map is a comparison point, not measured depth.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [full='vis',cropped='vertical']=process.argv.slice(2)
const {bilinear}=Function(fs.readFileSync(__dirname+'/../src/engine.js','utf8')+';return {bilinear}')()
for(const [min,max] of [[.1,2],[.01,.05]]){
const rows=[]
for(const r of require('./split.cjs')){
 const file=path.join(cropped,r.name)
 const {x,crop,w,h}=JSON.parse(fs.readFileSync(file+'.json'))
 const raw=fs.readFileSync(path.join(full,r.name+'.raw'))
 const land={w:448,h:raw.length/448,data:raw},portrait={w,h,data:fs.readFileSync(file+'.raw')}
 const pts=[]
 for(let j=0;j<18;j++)for(let i=0;i<11;i++){
  const u=(i+.5)/11,v=(j+.5)/18
  pts.push([bilinear(land,(x+crop*u)/r.w,v),bilinear(portrait,u,v)])
 }
 let n=0,inversions=0,ties=0
 for(let i=1;i<pts.length;i++)for(let j=0;j<i;j++){
  const a=pts[i][0]-pts[j][0],b=pts[i][1]-pts[j][1]
  if(Math.abs(a)<min||Math.abs(a)>=max)continue
  n++
  if(Math.abs(b)<.01)ties++
  else if(a*b<0)inversions++
 }
 if(n)rows.push({w,n,inv:inversions/n,tie:ties/n,agree:(n-inversions-ties)/n})
}
for(const w of [252,336,0]){
 const sub=rows.filter(r=>!w||r.w===w)
 function pct(key,t){
  const a=sub.map(v=>v[key]).sort((a,b)=>a-b)
  return +(100*a[Math.floor(t*a.length)]).toFixed(2)
 }
 assert(sub.length)
 console.log(min,w,sub.length,'agreement P10/50/90',...[.1,.5,.9].map(t=>pct('agree',t)),'inversions P50',pct('inv',.5),'ties P50',pct('tie',.5),'agreement <90%',sub.filter(r=>r.agree<.9).length)
}
}
