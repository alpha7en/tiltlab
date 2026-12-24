// Run with vertical.mjs outputs. Optional second argument is the old src directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [folder='vertical',source=path.join(__dirname,'../src')]=process.argv.slice(2)
const {cityFocus,miniOptics,bilinear,isSharp,tuneScale}=Function(['engine','geometry','scene'].map(k=>fs.readFileSync(path.join(source,k+'.js'),'utf8')).join('\n')+';return {cityFocus,miniOptics,bilinear,isSharp,tuneScale}')()
const A={sx:0,sy:0,shift:0,pos:[.5,.5]}
const s={A,B:A,mini:true,active:'A',depth:true,dual:false,front:12,rear:180,aperture:2.8,focal:40,scale:48}
function test(m,labels,state){
 const lens=miniOptics(state,m),abs=(x,y)=>Math.abs(lens.raw(x,y,bilinear(m,x,y)))
 const sample=[]
 for(let j=0;j<100;j++)for(let i=0;i<60;i++)sample.push(abs((i+.5)/60,(j+.5)/100))
 sample.sort((a,b)=>a-b)
 const cut=sample[479]
 let sharp=0,fixed=0
 for(const [x,y,w,h] of labels){
  let hits=0,eq=0
  for(let j=1;j<=3;j++)for(let i=1;i<=3;i++){
   const r=abs(x+i*w/4,y+j*h/4)
   if(isSharp(r))hits++
   if(r<=cut)eq++
  }
  sharp+=+(hits>=5);fixed+=+(eq>=5)
 }
 return {share:sample.filter(isSharp).length/6000,area:sample.filter(v=>v<=cut).length/6000,sharp,fixed}
}
const rows=[]
for(const row of require('./split.cjs')){
 const file=path.join(folder,row.name)
 if(process.env.PARTIAL&&!fs.existsSync(file+'.json'))continue
 const {x,crop,w,h}=JSON.parse(fs.readFileSync(file+'.json'))
 const labels=row.labels.filter(l=>l[4]===1&&l[5]>0&&l[5]<=10&&l[0]>=x&&l[0]+l[2]<=x+crop)
  .map(([a,b,u,v])=>[(a-x)/crop,b/row.h,u/crop,v/row.h])
 const m={w,h,data:fs.readFileSync(file+'.raw')},pic={width:w,height:h,data:fs.readFileSync(file+'.rgba')}
 assert.equal(m.data.length,w*h)
 const ret=cityFocus(m,pic,s),pick=ret.variants?.[0],center={...s,scale:tuneScale(s,m)}
 const auto=pick?{...s,A:pick.A,scale:pick.scale}:center
 const extra=ret.variants?.find(v=>v.key==='nearer'||v.key==='farther')
 const second=extra&&test(m,labels,{...s,A:extra.A,scale:extra.scale})
 rows.push({second,name:row.name,split:row.split,w,n:labels.length,ground:!!ret.ground,vp:!!ret.vp,key:pick?.key||'fallback',
 center:test(m,labels,center),auto:test(m,labels,auto)})
}
for(const split of ['dev','test','all'])for(const w of [252,336,0]){
 const a=rows.filter(r=>(split==='all'||r.split===split)&&(!w||w===r.w))
 const b=a.filter(r=>r.n)
 console.log(split,w,'alternative',b.filter(r=>r.second).length,'additional hits',b.filter(r=>!r.auto.sharp&&r.second?.sharp).length)
 console.log(split,w,a.length,b.length,a.filter(r=>r.key==='fallback').length,a.filter(r=>r.ground).length,a.filter(r=>r.vp).length,...['center','auto'].map(k=>[b.filter(r=>r[k].sharp).length,b.filter(r=>r[k].fixed).length,...['share','area'].map(j=>+(100*b.reduce((v,r)=>v+r[k][j],0)/b.length).toFixed(2))].join('/')))
}
if(process.env.RESULT)fs.writeFileSync(process.env.RESULT,JSON.stringify(rows))
