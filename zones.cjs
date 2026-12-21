const fs=require('node:fs'),assert=require('node:assert/strict')
const {fitZones,zoneReport,zoneSample}=Function(['engine','zones'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+';return {fitZones,zoneReport,zoneSample}')()
const box=(x,y,w=0)=>({weight:1,box:[x-w,y-w,x+w,y+w]})
const base={mini:true,dual:false,focal:40,aperture:2.8,scale:28,front:12,rear:180}
for(const [w,h] of [[200,150],[130,220],[201,201]]){
 const m={w,h,data:Uint8Array.from({length:w*h},(_,i)=>Math.round(25+80*(i%w)/w+105*Math.floor(i/w)/h))}
 const s={...base,zones:[box(.12,.23,.06),box(.81,.25,.07),box(.72,.87,.05),box(.11,.75),box(.4,.41)]}
 const original=JSON.stringify(s)
 const flat=fitZones(m,s,false),fit=fitZones(m,s)
 assert(fit.loss<flat.loss&&fit.angle>0&&fit.angle<=15)
 assert.equal(flat.angle,0)
 assert.equal(zoneSample(m,s.zones[0]).length,121)
 assert.equal(zoneSample(m,s.zones[3]).length,1)
 assert(zoneReport(m,{...s,A:fit.A}).every(z=>z.hit===1))
 assert.equal(original,JSON.stringify(s))
 assert.throws(()=>fitZones(m,{...s,dual:true}))
 assert.throws(()=>fitZones(m,{...s,zones:[]}))
 m.data.fill(120)
 const targets=[box(.2,.5),box(.8,.5),{...box(.5,.15),blur:true}]
 const t={...base,zones:targets}
 const result=fitZones(m,t)
 assert(zoneReport(m,{...t,A:result.A}).every(z=>z.hit===1))
 const conflict={...base,zones:[box(.5,.5),{...box(.5,.5),blur:true}]}
 assert(zoneReport(m,{...conflict,A:fitZones(m,conflict).A}).some(z=>!z.hit))
 assert.equal(fitZones(m,{...s,zones:s.zones.slice(0,2)}).angle,0)
 m.data.forEach((_,i)=>{m.data[i]=i%w<w/2?70:190})
 const pair=[box(.2,.5),box(.8,.5)]
 for(const j of [0,1]){
  const settings={...base,zones:pair.map((z,i)=>({...z,weight:i===j?3:1}))}
  const plan=fitZones(m,settings,false)
  const stats=zoneReport(m,{...settings,A:plan.A})
  assert(stats[j].mid<stats[1-j].mid)
 }
}
console.log('Area and spot fitting, background, weights, flat baseline, conflicts and refusals OK')
