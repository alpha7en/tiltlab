let pivotDiff=false,pivotPicking=-1,pivotEditing=false
const pivotFormat=x=>x.toFixed(2).replace('.',',')
function pivotControls(){
 const p=active(),pins=p.pins,ok=map&&pins?.length>=2&&tab==='focus'&&!three&&styleTool==='single'
 $('pivotPanel').hidden=!map
 $('pivotTools').hidden=!ok
 $('pivotIntro').hidden=!!ok
 if(!ok||!marks||before||showMap)pivotDiff=false
 if(!ok||!marks||showMap)pivotPicking=-1
 press('pivotDiff',pivotDiff)
 if(!ok)return
 inspectPins()
 const physical=S.mini,report=physical?pivotReport(map,S,p):null
 const r=pt=>physical?report.r(pt):Math.abs(radiusAt({...S,A:p,dual:false},map)(...pt,median(map,...pt)))
 const radii=pins.map(r)
 $('pivotSummary').textContent=physical?(report.valid?
  'Объектив '+pivotFormat(report.lens.angle)+'° · плоскость '+pivotFormat(report.angle)+'° к матрице':
  'Угол вне модели. Включено приближение.'):'Свободная кривая · для углов выбери «Физическая оптика»'
 $('pivotSummary').textContent+=S.dual?' · только '+S.active:''
 let basis
 try{basis=pivotBasis(map,pins)}
 catch(e){
  $('pivotHint').textContent=e.message
  $('pivotTools').hidden=true;$('pivotIntro').hidden=false;pivotDiff=false;pivotPicking=-1
  return
 }
 const t=basis.project(p)
 const rail=$('pivotTurn')
 rail.min=Math.min(-300,Math.floor(t*100));rail.max=Math.max(300,Math.ceil(t*100))
 rail.value=t*100;rail.style.setProperty('--pct',(rail.value-rail.min)/(rail.max-rail.min)*100+'%')
 const locked=radii.slice(0,2).every(a=>a<1e-4)&&Math.abs(p.sx-basis.base.sx-100*t*basis.u)<.001&&Math.abs(p.sy-basis.base.sy-100*t*basis.v)<.001
 $('pivotTurnLabel').textContent=locked?'Опоры 1 и 2 закреплены':'Вернуть обе опоры в фокус'
 $('pivotRead').textContent=locked?pivotFormat(t):'↔'
 $('pivotFit3').disabled=pins.length<3
 $('pivotTarget').hidden=!physical||pins.length<3
 $('pivotSeparate').disabled=!physical||pins.length<3
 if(p.rule==='exclude'&&p.goal!==undefined&&$('pivotGoal').dataset.applied!==String(p.goal))$('pivotGoal').value=p.goal
 $('pivotGoal').dataset.applied=p.rule==='exclude'?String(p.goal):''
 $('pivotGoal').oninput()
 for(let j=0;j<3;j++){
  const el=$('pivotPin'+j)
  el.textContent=j>=pins.length?'+ Точка 3':(j+1)+' · '+pivotFormat(radii[j])
  el.classList.toggle('inFocus',j<pins.length&&isSharp(radii[j]))
  el.setAttribute('aria-label',j>=pins.length?'Добавить точку 3':'Переставить точку '+(j+1)+', радиус '+pivotFormat(radii[j]))
  press(el.id,j===pivotPicking)
 }
 $('pivotHint').textContent=pivotPicking>=0?'Коснись фото для точки '+(pivotPicking+1)+'. '+(pivotPicking===2?'Точка 3 станет замером без поворота плоскости.':'Повторное нажатие отменяет выбор.'):
  pivotDiff?'Бирюза появилась в резкости, розовый вышел. Сравнение с плоскостью через 1 без наклона.':
  (pins.length<3?'Добавь точку 3, чтобы измерить размытие фона.':
   p.rule==='three'?'Все три точки задают плоскость. Тяни любую из них.':
   p.rule==='exclude'?'Опоры 1 и 2 в фокусе. При переносе подберу наклон для размытия точки 3.':
   p.rule==='flat'?'Плоскость параллельна матрице. Фокус задаёт точка 1.':
   p.rule==='fixed'?'Наклон зафиксирован. Фокус задаёт точка 1.':
   'Опоры 1 и 2 задают плоскость. Белая точка 3 измеряет размытие.')+' Радиусы в px на 1000.'
 if(pivotDiff){
  $('legend').className='pivot';$('leftKey').textContent='Ушло';$('rightKey').textContent='Добавилось'
 }
}
function pivotSet(p,quick=false){
 if(!quick||!pivotEditing)remember()
 const diff=pivotDiff
 resetTools()
 pivotEditing=quick; pivotDiff=diff
 S[S.active]=p;S.lesson=null
 showMap=false;geometryVisible=false
 refresh(quick)
}
function pivotAction(fn){
 if(!active().pins||!map)return
 try{pivotSet(fn(active().pins))}
 catch(e){notify(e.message);pivotControls()}
}
$('pivotZero').onclick=()=>pivotAction(pins=>({...flatPlane(pins[0]),pins,rule:'flat'}))
$('pivotX').onclick=()=>pivotAction(pins=>pivotAxis(map,pins,0))
$('pivotY').onclick=()=>pivotAction(pins=>pivotAxis(map,pins,1))
$('pivotFit2').onclick=()=>pivotAction(pins=>pivotAt(map,pins,0))
$('pivotFit3').onclick=()=>pivotAction(pins=>pivotFit(map,pins))
$('pivotGoal').oninput=()=>{
 const el=$('pivotGoal')
 el.style.setProperty('--pct',(el.value-el.min)/(el.max-el.min)*100+'%')
 $('pivotGoalRead').textContent=pivotFormat(+el.value)+' px / 1000'
}
$('pivotSeparate').onclick=()=>pivotAction(pins=>pivotExclude(map,S,pins,+$('pivotGoal').value))
$('pivotTurn').oninput=e=>{
 if(!map||!active().pins)return
 try{pivotSet(pivotAt(map,active().pins,+e.target.value/100),true)}
 catch(err){notify(err.message);pivotControls()}
}
$('pivotTurn').onchange=()=>{pivotEditing=false;refresh()}
$('pivotDiff').onclick=()=>{pivotDiff=!pivotDiff;focusView(true)}
for(let j=0;j<3;j++)$('pivotPin'+j).onclick=()=>{
 pivotPicking=pivotPicking===j?-1:j
 focusView(true)
}
function pivotPlace(pt){
 const pins=active().pins.slice()
 pins[pivotPicking]=pt
 // The third point doubles as a probe. Measuring it does not rotate the plane.
 if(pivotPicking===2){
  const p=active(),release=['exclude','three'].includes(p.rule)
  pivotAction(()=>release?{...p,pins,rule:'turn',goal:undefined}:{...p,pins})
 }else pivotAction(()=>movedPlane(active(),pivotPicking,pt))
}
$('pivotPanel').ontoggle=()=>{if($('pivotPanel').open)$('zonePanel').open=false;pivotPicking=-1;if(!$('pivotPanel').open&&pivotDiff){pivotDiff=false;focusView(true)}else{pivotControls();overlay()}}
$('pivotStart').onclick=()=>{$('two').click();notify('Поставь две точки на разных дистанциях')}
function pivotDemo(id,k){
 const item=focusCases.find(t=>t.id===id)
 if(!item||demoScene!==lessons[item.scene][0]||!Number.isInteger(k)||k<0||k>2)return
 const s={...defaults(),...caseOptics(item,k),sat:0,contrast:0,scaleSet:true}
 const p=focusCasePlane(item,k,map,s)
 remember();Object.assign(S,{...s,A:p,ai:100,lesson:null})
 $('guides').open=false;$('pivotPanel').open=true
 selectTab('focus');marks=false;refresh()
}
function inspectPins(){
 const el=$('patchList')
 if(!$('patchPanel').open||!active().pins||!map)return
 const state={...S,A:active(),dual:false}
 el.replaceChildren()
 const size=+$('patchSize').value
 $('patchRead').textContent=size+'%'
 $('patchSize').style.setProperty('--pct',(size-1)*100/14+'%')
 active().pins.forEach((p,i)=>{
  const {share,p90,jump}=focusPatch(state,map,p,size)
  const row=document.createElement('button')
  row.textContent=(i+1)+' · '+Math.round(100*share)+'% резко · R90 '+pivotFormat(p90)+(jump>.09?' · скачок':'')
  row.title='Приблизить точку '+(i+1);row.className='soft full'
  row.onclick=()=>{focusView(true);setWindow(Math.min(8,36/size),p)}
  el.append(row)
 })
}
$('patchPanel').ontoggle=()=>{inspectPins();if($('patchPanel').open&&active().pins&&tab==='focus')focusView(true);else overlay()}
$('patchSize').oninput=()=>{inspectPins();overlay()}
