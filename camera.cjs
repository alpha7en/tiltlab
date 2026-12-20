// Run with node camera.cjs. The same function is also run against Prague's
// depth samples before publishing. The synthetic sweep needs no image decoder.
const fs=require('node:fs')
const testCamera=new Function(['engine','course'].map(k=>fs.readFileSync(__dirname+'/src/'+k+'.js','utf8')).join('\n')+';return ('+checks.toString()+')')
testCamera()()
function checks(real){
 const assert=(v,msg)=>{if(!v)throw Error(msg)}
 const same=(a,b)=>assert(Math.abs(a-b)<1e-7,'Expected '+a+' ≈ '+b)
 const m=real||{w:120,h:90,data:new Uint8Array(10800).fill(94)}
 const s={A:{pos:[.5,.5],shift:0,sx:0,sy:0},scale:56,aperture:2.8,focal:40,front:12,rear:180}
 for(const scale of [1,56])for(let i=-100;i<=300;i++){
  s.scale=scale
  const t=cameraPlane(s,m,i)
  const {cs,sn,nx,ny,alpha,opt,v,z0}=t
  assert(!opt.A.approx,'Tilt outside model')
  same(v,40*opt.A.t)
  same(Math.abs(alpha)*180/Math.PI,opt.A.angle)
  same(t.radius(cs,sn),0)
  if(i===-100)same(t.radius(cs,sn-.08),0)
  if(i===300)for(const x of [.64,cs,1.22])same(t.radius(x,sn),0)
  if(i===0){same(alpha,0);same(nx,cs);same(ny,sn)}
  // Compare actual projected sensor rows with the side view across the field.
  for(let j=1;j<=9;j++){
   const y=j/10,z=.6+j*.08,Y=z*(y-.5)*27/v
   const inv=1/(z0*z),sample=(inv-opt.inv(0))/(opt.inv(1)-opt.inv(0))
   if(sample<0||sample>1)continue
   same(Math.abs(opt.raw(.5,y,sample)),t.radius(cs*z-sn*Y,sn*z+cs*Y))
  }
 }
 console.log('802 camera settings OK')
}
