let cityPlan=null,cityJob=null,geometryVisible=false
const cityNames={road:'Улица',wall:'Фасад',subject:'Сюжет'}
function cityKey(){
 return JSON.stringify([S.A,S.scale,S.active,S.mini,S.dual,S.aperture,S.focal,S.front,S.rear,S.anchors,S.sat,S.paint,S.warm,S.contrast,S.lights,S.reveal,S.occlusion,S.iris])
}
function cityControls(){
 const valid=cityPlan&&cityPlan.map===map&&cityPlan.key===cityKey()
 if(!valid){cityPlan=null;geometryVisible=false}
 $('cityPlan').hidden=!valid
 $('focusMask').parentElement.hidden=!!valid
 press('cityMask',marks&&!before)
 press('cityResult',!marks&&!before&&!showMap&&!geometryVisible)
 for(const k of ['quickCity','scanCity','lockCity'])$(k).disabled=!!cityJob||!map
 $('quickCity').hidden=!map
 $('cityWait').hidden=!cityJob
 $('scanCity').textContent=cityJob?'Анализ…':'Авто · город'
 $('quickCity').textContent=cityJob?'Ищу плоскости…':'Авто · геометрия города'
 press('cityLines',geometryVisible)
 press('paintOff',S.paint===0)
 press('paintOn',S.paint>0)
}
function citySelect(index,initial=false){
 if(!cityPlan||cityPlan.map!==map)return
 const v=cityPlan.variants[index]
 remember();resetTools()
 Object.assign(S,{mini:true,dual:false,active:'A',A:{...v.A,pos:v.A.pos.slice()},scale:v.scale,scaleSet:true,lesson:null})
 cityPlan.index=index;cityPlan.key=cityKey()
 if(initial){
  geometryVisible=false
  $('cityCards').replaceChildren()
  cityPlan.variants.forEach((choice,i)=>{
   const b=document.createElement('button'),c=document.createElement('canvas'),desc=document.createElement('small')
   c.width=choice.thumb.w;c.height=choice.thumb.h;c.getContext('2d').putImageData(new ImageData(choice.thumb.data,c.width,c.height),0,0)
   b.append(c,cityNames[choice.key]);desc.textContent=i===0?'Выбор авто':choice.angle.toFixed(1).replace('.',',')+'°'
   b.append(desc);b.onclick=()=>citySelect(i);$('cityCards').append(b)
  })
  if(tab!=='focus')selectTab('focus')
 }
 Array.from($('cityCards').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
 const note=v.key==='road'?'Неполный наклон сохраняет переход вдоль земли.':v.key==='wall'?'Наклон вдоль поверхности с вертикальными границами.':'Одна дистанция на весь кадр. Фокус на локальных деталях.'
 $('cityWhy').textContent=note+' Наклон '+v.angle.toFixed(1).replace('.',',')+'° · в резкости ≈ '+fmt(v.stats.sharp)+' · 1∶'+v.scale
 $('cityEvidence').textContent=(cityPlan.ground?'Зелёные точки — опора предполагаемой земли. Белый пунктир — её пересечение с плоскостью фокуса. ':'Земля не определена. ')+(cityPlan.vp?'Жёлтые лучи — предполагаемое направление улицы.':'Устойчивого схода линий нет.')+' Проверь по фото.'
 $('cityLines').disabled=!cityPlan.ground
 $('cityEvidence').hidden=!geometryVisible
 if(initial)marks=false
 before=showMap=false;refresh()
}
async function scanCity(locked=false){
 if(!map||cityJob||loading||exporting)return
 if(tab==='depth'&&chosen!=='final'&&chosen!=='photo')applyMap(chosen)
 const source=map,photo=img,config=JSON.stringify(S),start=tab,abort=new AbortController()
 cityJob=abort;cityControls()
 try{
  const plan=await compute({type:'city',map,pic:readPixels(800),state:S,anchor:locked?active().pos:null},[],abort.signal)
  if(map!==source||img!==photo||JSON.stringify(S)!==config||tab!==start)return
  if(plan.problem){notify(plan.problem);return}
  cityPlan={...plan,map}
  citySelect(0,true)
 }catch(e){if(!abort.signal.aborted)notify(e.message)}
 finally{cityJob=null;cityControls()}
}
function drawCity(g,w,h){
 if(!geometryVisible||!cityPlan||tab!=='focus'||!cityPlan.ground)return
 const {ground:t,vp}=cityPlan
 g.save();g.shadowBlur=2;g.lineWidth=2;g.fillStyle='#83ffe9'
 for(let j=9;j<20;j++)for(let i=3;i<37;i++){
  const x=(i+.5)/40,y=(j+.5)/20
  if(Math.abs(t.a+t.b*x+t.c*y-bilinear(map,x,y))<.04)g.fillRect(x*w-2,y*h-2,5,5)
 }
 if(vp){
  g.strokeStyle='#ffc762';g.globalAlpha=.85
  for(const l of vp.lines){
   g.beginPath();g.moveTo(vp.x*w,vp.y*h);g.lineTo((l.m*l.hi+l.b)*w,l.hi*h);g.stroke()
  }
 }
 const [a,b,c]=plane(S.A,map),A=t.a-a,B=t.b-b,C=t.c-c
 g.strokeStyle='#fff';g.setLineDash([14,9]);g.lineWidth=3;g.beginPath()
 if(Math.abs(C)>Math.abs(B)){g.moveTo(0,-A*h/C);g.lineTo(w,-(A+B)*h/C)}
 else if(Math.abs(B)>1e-6){g.moveTo(-A*w/B,0);g.lineTo(-(A+C)*w/B,h)}
 g.stroke();g.restore()
}
$('cityLines').onclick=()=>{
 geometryVisible=!geometryVisible;$('cityEvidence').hidden=!geometryVisible
 marks=showMap=before=false;sync();display()
}
$('quickCity').onclick=$('scanCity').onclick=()=>scanCity()
$('lockCity').onclick=()=>scanCity(true)
$('cancelCity').onclick=()=>cityJob?.abort()
let paintStrength=65
$('paintOff').onclick=()=>{if(S.paint){remember();paintStrength=S.paint;S.paint=0;refresh()}}
$('paintOn').onclick=()=>{if(!S.paint){remember();S.paint=paintStrength;refresh()}}
$('cityMask').onclick=()=>{geometryVisible=false;$('cityEvidence').hidden=true;focusView(true)}
$('cityResult').onclick=()=>{geometryVisible=false;$('cityEvidence').hidden=true;focusView(false)}
