// Decompose a plane into its gradient along the 1–2 segment and its
// perpendicular component, in square sensor coordinates. Changing only
// the latter preserves the fitted inverse depth at both ends.
function pivotBasis(m,pins){
 const [p,q]=pins
 const d=Math.max(m.w,m.h),w=m.w/d,h=m.h/d
 const x=w*(q[0]-p[0]),y=h*(q[1]-p[1]),length=Math.hypot(x,y)
 const base=throughTwo(pins,m)
 const u=-y*w/length,v=x*h/length
 return {base,u,v,project:a=>((a.sx-base.sx)*u/(w*w)+(a.sy-base.sy)*v/(h*h))/100}
}
function pivotAt(m,pins,t){
 const {base,u,v}=pivotBasis(m,pins)
 const sx=base.sx+100*t*u,sy=base.sy+100*t*v
 if(!Number.isFinite(sx+sy)||Math.max(Math.abs(sx),Math.abs(sy))>300)throw Error('Слишком крутой поворот. Уменьши наклон или разнеси опоры.')
 return {...base,sx,sy,pins,rule:'turn'}
}
function pivotFit(m,pins){
 if(pins.length<3)return pivotAt(m,pins,0)
 return {...solve(pins,m),pins,rule:'three'}
}
function pivotReport(m,s,p){
 const model=miniOptics({...s,A:p,dual:false},m),lens=model.A
 const r=pt=>Math.abs(lens.raw(...pt,median(m,...pt)))
 const valid=!lens.approx&&lens.at>0
 const center=lens.q(.5,.5)
 const angle=valid?Math.atan2(Math.sin(lens.angle*Math.PI/180)/s.focal,Math.abs(center))*180/Math.PI:null
 return {angle,lens,valid,r}
}
// Find the smallest change from the two-point solution meeting a requested
// radius at point 3. Reject excessive tilt, clipping and infeasible angles.
function pivotExclude(m,s,pins,goal=4){
 if(pins.length!==3)throw Error('Укажи третью точку на фоне.')
 const basis=pivotBasis(m,pins),[a,,c]=pins
 const span=basis.u*(c[0]-a[0])+basis.v*(c[1]-a[1])
 const error='Не удаётся отделить точку 3. Укажи фон дальше от линии 1–2 или измени оптику.'
 for(let j=0;j<=300;j++){
  if(j&&Math.abs(span)<.003)break
  let best=null
  for(const sign of j?[1,-1]:[1]){
   let p
   try{p=pivotAt(m,pins,sign*j/100)}catch{continue}
   const {valid,r,lens}=pivotReport(m,s,p)
   if(!valid||lens.angle>15||r(c)<goal||r(a)>.001||r(pins[1])>.001)continue
   if(best&&lens.angle>=best.angle)continue
   const stats=miniStats({...s,A:p,dual:false},m)
   if(stats.clip<=.04)best={p,angle:lens.angle}
  }
  if(best)return {...best.p,rule:'exclude',goal}
 }
 throw Error(error)
}
const focusCases=[
 {id:'avenue',scene:'street',name:'Улица',scale:25,pixels:[[522,474],[562,326],[537,524]],labels:['Без наклона','Вдоль улицы','Поперёк']},
 {id:'windows',scene:'facade',name:'Фасад',scale:34,pixels:[[197,412],[400,344],[310,283]],labels:['Без наклона','Боковой','По стене']},
 {id:'zebra',scene:'crossing',name:'Переход',scale:32,pixels:[[702,558],[647,429],[779,477]],labels:['Без наклона','Две опоры','Три опоры']},
 {id:'cars',scene:'street',name:'Ряд машин',scale:28,pixels:[[144,605],[496,429],[344,283]],labels:['Две машины','Вместе с окном','Отделить фон']},
 {id:'scale',scene:'street',name:'Масштаб',scale:5,pixels:[[501,429],[555,126],[95,429]],labels:['Город · 0°','Макет · 0°','Город · наклон']}
]
function caseOptics(item,k){
 return item.id==='scale'?{scale:k===1?item.scale:1,focal:90}:{scale:item.scale}
}
function focusCasePlane(item,k,m,s){
 const pins=item.pixels.map(([x,y])=>[x/1120,y/(item.scene==='crossing'?630:840)])
 const [a,b]=pins,flat={pos:a,sx:0,sy:0,shift:0,pins,rule:'flat'}
 if(item.id==='scale'){
  if(k!==2)return flat
  // Match only the distant roof, keeping the car in focus and the city at 1:1.
  const target=pivotReport(m,{...s,scale:item.scale},flat).r(b)
  const trial=v=>({...flat,sy:-v,rule:'fixed'})
  let lo=0,hi=300
  if(pivotReport(m,s,trial(hi)).r(b)<target)throw Error('Слишком большой наклон для этого сравнения.')
  for(let n=0;n<28;n++){
   const mid=(lo+hi)/2
   if(pivotReport(m,s,trial(mid)).r(b)<target)lo=mid;else hi=mid
  }
  return trial(hi)
 }
 if(item.id==='cars')return k===2?pivotExclude(m,s,pins):k===1?pivotFit(m,pins):pivotAt(m,pins,0)
 if(!k)return flat
 if(item.id==='avenue'){
  const y=(median(m,...b)-median(m,...a))/(b[1]-a[1])
  return {...flat,rule:k===1?'y':'fixed',sy:100*y*(k===1?1:-.45)}
 }
 if(k===2)return pivotFit(m,pins)
 if(item.id==='windows')return {...flat,rule:'x',sx:100*(median(m,...b)-median(m,...a))/(b[0]-a[0])}
 return pivotAt(m,pins,0)
}
function pivotAxis(m,pins,axis){
 const [a,b]=pins,d=b[axis]-a[axis]
 if(Math.abs(d)<.035)throw Error('Слишком малое расстояние по выбранной оси. Разнеси точки или выбери «По двум».')
 const k=100*(median(m,...b)-median(m,...a))/d
 if(Math.abs(k)>300)throw Error('Слишком крутой наклон. Попробуй «По двум».')
 return {pos:a,shift:0,sx:axis===0?k:0,sy:axis===1?k:0,pins,rule:axis===0?'x':'y'}
}
