const fs=require('fs'),assert=require('assert')
const dir='../src/',lib=new Function(['engine','geometry','scene'].map(k=>fs.readFileSync(dir+k+'.js','utf8')).join('\n')+';return {cityFocus,miniOptics,miniStats,tuneScale,propose,render,bilinear,isSharp}')()
const {cityFocus,miniOptics,miniStats,tuneScale,propose,render,bilinear,isSharp}=lib
const A={sx:0,sy:0,shift:0,pos:[.5,.5]}
const state={A,B:A,mini:true,active:'A',depth:true,dual:false,front:12,rear:180,aperture:2.8,focal:40,scale:48,occlusion:96,sat:5,contrast:2,warm:0,iris:'disk'}
const data=require('./split.cjs'),split=process.argv[2]||'dev',rows=[]
function evaluate(m,a,s){
 const lens=miniOptics(s,m),abs=(x,y)=>Math.abs(lens.raw(x,y,bilinear(m,x,y)))
 const sample=[]
 for(let j=0;j<60;j++)for(let i=0;i<100;i++)sample.push(abs((i+.5)/100,(j+.5)/60))
 sample.sort((a,b)=>a-b)
 const cut=sample[479]
 let sharp=0,fixed=0
 for(const [x,y,w,h] of a){
  let hits=0,eq=0
  for(let j=1;j<=3;j++)for(let i=1;i<=3;i++){
   const r=abs(x+i*w/4,y+j*h/4)
   if(isSharp(r))hits++
   if(r<=cut)eq++
  }
  sharp+=+(hits>=5);fixed+=+(eq>=5)
 }
 return {share:sample.filter(isSharp).length/sample.length,p85:sample[5100],clip:sample.filter(v=>v>42).length/sample.length,area:sample.filter(v=>v<=cut).length/sample.length,sharp,fixed,count:a.length}
}
for(const r of data.filter(d=>d.split===split)){
 const path='vis/'+r.name
 assert(fs.existsSync(path+'.raw'),'Missing depth for '+r.name)
 const w=448,raw=fs.readFileSync(path+'.raw'),h=raw.length/w,m={w,h,data:raw},pic={width:w,height:h,data:fs.readFileSync(path+'.rgba')}
 const labels=r.labels.filter(l=>l[4]===1&&l[5]>0&&l[5]<=10).map(([x,y,w,h])=>[x/r.w,y/r.h,w/r.w,h/r.h])
 const s={...state,scale:tuneScale(state,m)},local=propose(m,[.38,.38,.62,.62],[.5,.5],s).best
 const start=performance.now(),ret=cityFocus(m,pic,s),ms=performance.now()-start
 const pick=ret.variants?.[0]||s
 const config={...s,A:pick.A,scale:pick.scale}
 const row={name:r.name,g:r.group,key:pick.key||'fallback',road:!!ret.ground,vp:!!ret.vp,facade:!!ret.variants?.some(v=>v.key==='wall'),ms,old:evaluate(m,labels,s),local:evaluate(m,labels,{...s,A:local.p}),auto:evaluate(m,labels,config),A:pick.A,scale:pick.scale}
 if(process.env.RENDER){
  const rawOut=render(pic.data,w,h,m,config)
  assert.equal(rawOut.length,pic.data.length)
  assert(rawOut[3]===255)
  fs.writeFileSync(path+'.out',rawOut)
 }
 rows.push(row)
}
assert(rows.length>0,'choose dev or test')
fs.writeFileSync(split+'.json',JSON.stringify(rows))
const stats=k=>rows.filter(k).length
console.log(split,rows.length,stats(r=>r.road),stats(r=>r.vp),stats(r=>r.facade))
for(const k of ['subject','road','wall','fallback'])console.log(k,stats(r=>r.key===k))
for(const k of ['old','local','auto']){
 const avg=f=>+(rows.reduce((s,t)=>s+f(t[k]),0)/rows.length).toFixed(4)
 console.log(k,stats(r=>r[k].sharp>0),stats(r=>r[k].fixed>0),avg(e=>e.sharp/e.count),avg(e=>e.fixed/e.count),avg(e=>e.share),avg(e=>e.area),avg(e=>e.p85),stats(r=>r[k].clip>.04))
}
console.log('ms',rows.map(t=>t.ms).sort((a,b)=>a-b)[Math.floor(rows.length/2)])
