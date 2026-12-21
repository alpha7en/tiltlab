// A workspace chooses visible tools, never a new set of processing parameters.
const wb=$('workbench'),startQuery=new URL(location.href).searchParams
let workspace=startQuery.has('example')||standalone?'manual':'auto'
let hand=false,autoPending=null,autoEditing=false
const rooms={depth:'cards',focus:'place',lens:'lens'}
const roomLabels={
 depth:{cards:'Карты',ai:'ИИ',sources:'Импорт',mix:'Гибрид'},
 focus:{place:'Плоскости',cloud:'Облако',study:'Примеры'},
 lens:{lens:'Объектив',test:'Замер',metric:'Дистанции',bokeh:'Боке'}
}
const showPart=(id,show)=>$(id).classList.toggle('workHide',!show)
const showSelector=(sel,show)=>$$(sel).forEach(el=>el.classList.toggle('workHide',!show))
const workNames={auto:'Авто',manual:'Вручную',lab:'Лаборатория'}
function paintMode(){
 for(const b of $$('[data-work],[data-start]'))b.setAttribute('aria-pressed',String(workspace===(b.dataset.work||b.dataset.start)))
 wb.dataset.work=workspace
}
function gotoWorkspace(next,at){
 if(!img)return
 if(next===workspace&&!at)return
 if(cityJob)cityJob.abort()
 autoPending=null;autoEditing=false;geometryVisible=false
 workspace=next;paintMode()
 const dest=at||(next==='auto'?'focus':!map?'depth':tab)
 hand=false
 $('zonePanel').open=$('pivotPanel').open=$('guides').open=false
 $('measureBox').open=$('inspectBlur').open=false
 if(next==='lab'&&dest==='depth'&&!map)rooms.depth='ai'
 if(dest==='focus'&&next!=='auto'){
  if(active().pins)$('pivotPanel').open=true
  else if(S.zones.length)$('zonePanel').open=true
 }
 if(next==='lab'&&dest==='focus')rooms.focus='place'
 selectTab(dest)
 if(dest!=='depth'||next==='auto')focusView(false)
}
for(const b of $$('[data-start]'))b.onclick=()=>{workspace=b.dataset.start;paintMode()}
for(const b of $$('[data-work]'))b.onclick=()=>gotoWorkspace(b.dataset.work)
$('goLab').onclick=()=>{
 const dest=tab==='color'?(map?'lens':'depth'):tab
 if(dest==='depth')rooms.depth=map?'cards':'ai'
 if(dest==='lens')rooms.lens=tab==='color'?'bokeh':'test'
 const from=tab
 gotoWorkspace('lab',dest)
 if(from==='color'&&dest==='lens')chooseRoom('bokeh')
}
$('autoManual').onclick=()=>gotoWorkspace('manual',map?'focus':'depth')
$('autoCancel').onclick=()=>{autoPending=null;$('aiCancel').click()}
$('autoRun').onclick=()=>{
 if(!map){
  if(currentAI)return
  autoPending=img;startAI()
  if(!currentAI)autoPending=null
  workflowUI();return
 }
 scanCity()
}
function afterAutoAI(){
 if(autoPending===img&&workspace==='auto'&&map){
  autoPending=null;selectTab('focus');focusView(false);scanCity()
 }
}
function autoState(){
 const working=!!currentAI
 $('autoRun').disabled=!!cityJob||working||loading
 $('autoRun').textContent=cityJob?'Ищу варианты…':working?'Расчёт глубины…':!map?'Создать глубину и подобрать фокус':cityPlan?'Повторить подбор':'Подобрать миниатюру'
 $('autoExplain').textContent=!map?'Глубина нужна для размытия. Модель запустится здесь, на устройстве.':cityPlan?'Выбери вариант. Коснись другой детали на фото, чтобы пересчитать фокус через неё.':'Подбор выберет одну плоскость и масштаб. Можно сразу коснуться нужной детали на фото.'
 $('autoCancel').hidden=!working
 $('autoOptions').hidden=!map||!!cityPlan
 $('autoStatus').textContent=working?$('aiStatus').textContent:!map?$('modelChoice').selectedOptions[0].textContent+' · '+$('netSize').value+' px. '+$('aiStatus').textContent:''
 $('autoFinish').hidden=!map||!S.mini||S.dual
 $('autoManual').textContent=map?'Уточнить фокус вручную →':'Выбрать источник глубины →'
 if(!map)return
 const range=$('autoStrength'),max=safeScale(S,sceneRange(S,map))
 range.max=max;range.value=Math.min(max,S.scale)
 range.style.setProperty('--pct',(range.value-1)/Math.max(1,max-1)*100+'%')
 $('autoValue').textContent='1∶'+range.value
 press('autoPaint',S.paint>0)
}
new MutationObserver(()=>{if(img&&workspace==='auto')autoState()}).observe($('aiStatus'),{childList:true,subtree:true,characterData:true})
function autoChange(fn,fast=false){
 if(!fast||!autoEditing)remember()
 autoEditing=fast;fn()
 if(cityPlan){
  cityPlan.key=cityKey()
  $('cityWhy').textContent=cityNames[cityPlan.variants[cityPlan.index].key]+' · свой вариант. Миниатюры показывают исходные настройки подбора.'
 }
 marks=before=showMap=geometryVisible=false;refresh(fast)
}
$('autoStrength').oninput=e=>autoChange(()=>{S.scale=+e.target.value;S.scaleSet=true},true)
$('autoStrength').onchange=()=>{autoEditing=false;refresh()}
$('autoResetScale').onclick=()=>autoChange(()=>{S.scale=tuneScale(S,map);S.scaleSet=true})
$('autoPaint').onclick=()=>autoChange(()=>{S.paint=S.paint?0:65})
$('resultView').onclick=()=>{geometryVisible=false;pivotDiff=false;focusView(false)}
function setHand(v){
 resetTools();hand=v
 $('zonePanel').open=$('pivotPanel').open=false
 focusView(v)
}
$('byHand').onclick=()=>setHand(true)

$('many').onclick=()=>{
 resetTools();hand=false
 $('pivotPanel').open=false;$('zonePanel').open=true
 focusView(true)
}
function chooseRoom(key){
 rooms[tab]=key;resetTools();pinning=false;hand=false
 $('zonePanel').open=$('pivotPanel').open=$('guides').open=false
 $('inspectBlur').open=$('measureBox').open=false
 if(key==='test')$('inspectBlur').open=true
 if(key==='metric'&&S.mini)$('measureBox').open=true
 if(key==='study')$('guides').open=true
 if(key==='cloud')$('volume').open=true
 if(key==='mix')$('expertMix').open=true
 if(tab==='depth'&&map)viewMap()
 else focusView(tab==='focus')
 document.querySelector('aside').scrollTop=0
}
function labNavigation(){
 const nav=$('labNav'),options=roomLabels[tab]
 nav.hidden=workspace!=='lab'||!options
 if(nav.hidden)return
 if(nav.dataset.tab!==tab){
  nav.dataset.tab=tab;nav.replaceChildren()
  for(const [key,label] of Object.entries(options)){
   const b=document.createElement('button');b.textContent=label;b.dataset.room=key
   b.onclick=()=>chooseRoom(key);nav.append(b)
  }
 }
 for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.room===rooms[tab]))
}
function workFocus(labMode){
 const place=!labMode||rooms.focus==='place',group=place&&$('zonePanel').open
 const pins=place&&!hand&&!group&&!three&&!!active().pins&&$('pivotPanel').open&&styleTool==='single'
 showPart('planes',place&&(labMode||S.dual))
 showPart('focusMethods',place)
 showPart('probe',place&&!group&&!pins&&!hand&&!three)
 showPart('pivotPanel',pins)
 showPart('zonePanel',group)
 showPart('guides',labMode&&!place&&rooms.focus==='study')
 showPart('volume',labMode&&rooms.focus==='cloud')
 showPart('focusSliders',place&&hand)
 showPart('variants',place&&!hand&&!group)
 showPart('focusCriterion',place&&hand)
 $('smartFocus').parentElement.classList.toggle('workHide',!place||group||pins||three||styleTool==='region')
 $('smartFocus').classList.toggle('workHide',hand)
 press('byHand',hand);press('many',group)
 if(hand)press('single',false)
 if(!hand&&!group&&!pins&&!three&&styleTool==='single'&&!S.anchors){
  $('probe').textContent='«Подобрать у точки» ищет наклон по глубине соседних деталей.'
 }
 if(group||pins){
  press('single',false)
  if(pins)press(active().rule==='three'?'three':'two',true)
 }

}
function workDepth(labMode){
 const room=labMode?rooms.depth:'simple',simple=!labMode
 for(const el of $('depth').children){
  const key=el.dataset.depthRoom
  el.classList.toggle('workHide',simple?!el.hasAttribute('data-simple'):key!==room)
 }
 showSelector('#lab > :not(.title,#cards,.pair,[data-next]),#lab>#ef,#lab>#cross,#lab>#reading',simple?false:true)
 showPart('modelShelf',labMode)
 showSelector('#models details',labMode)
 showPart('autoMix',labMode)
 if(simple&&map){
  $('adopt').parentElement.classList.toggle('workHide',chosen==='final')
  $('lab').querySelector('[data-next]').textContent='К фокусу →'
  $('lab').querySelector('[data-next]').classList.toggle('workHide',chosen!=='final')
 }else{
  $('adopt').parentElement.classList.remove('workHide')
  $('lab').querySelector('[data-next]').classList.remove('workHide')
 }
 const previewing=map&&showMap&&chosen!=='final'&&chosen!=='photo'
 $('mapNotice').hidden=!(previewing||labMode&&(!map&&room==='cards'||room==='mix'&&!map))
 $('mapNotice').textContent=previewing?'Просмотр · '+titles[chosen]+'. Нажми «Применить карту» в списке карт, чтобы заменить текущую.':'Сначала создай карту во вкладке «ИИ» или загрузи её через «Импорт».'
}
function workLens(labMode){
 const room=labMode?rooms.lens:'lens',base=room==='lens',bokeh=room==='bokeh',metric=room==='metric'
 $('lensIntro').textContent=metric&&!S.mini?'Для калибровки выбери физическую оптику во вкладке «Объектив».':S.mini?'Фокусное, диафрагма и масштаб определяют размытие.':'Здесь ты задаёшь форму перехода и радиус вручную.'
 showPart('lensIntro',base||metric&&!S.mini)
 showSelector('.modes27,#stop,#presets,#autoLens,#legacyInfo',base)
 showPart('inspectBlur',room==='test')
 showPart('miniInfo',base||metric)
 showSelector('#miniInfo>.panel27,#miniSliders',base)
 showSelector('#measureBox,#distanceStatus,#miniInfo>details:not(#measureBox)',metric)
 showSelector('#miniNote,#curvePlot,#dof',labMode)
 showSelector('#lensSliders,#lensSliders~p:not(#legacyInfo),#lensSliders~label',bokeh||base&&!S.mini)
 showSelector('#wrapblur,#wrapnear,#wrapfar,#wrapcurve,#wrapfade',!bokeh)
 showSelector('#wrapocclusion,#wrapreveal,#wraplights,#lensSliders~p:not(#legacyInfo),#lensSliders~label',bokeh)
 showPart('pupilControls',bokeh);showPart('radiusNote',bokeh)
}
function intentText(){
 if(view.pan)return 'Чтобы вернуться к правке, выключи «Двигать»'
 if(before)return 'Исходник · нажми «Фото», чтобы вернуться'
 if(pinning)return 'Касание добавит опору глубины'
 if(!map)return 'Для фокусировки нужна карта глубины'
 if(showMap)return mode==='wipe'?'Тяни разделитель для сравнения карт':tab==='depth'&&workspace==='lab'?'Коснись фото для замера глубины':'Просмотр глубины · нажми «Фото» для возврата'
 if(workspace==='auto')return cityJob?'Ищу фокус по геометрии сцены':'Коснись детали для автоподбора через неё'
 if(tab==='lens'&&$('inspectBlur').open)return 'Коснись фото для замера размытия'
 if(tab==='lens'&&targetAnchor>=0)return 'Укажи '+(targetAnchor?'дальнюю':'ближнюю')+' опору'
 if(tab!=='focus')return 'Для перемещения фокуса выбери «Фокус»'
 if(workspace==='lab'&&rooms.focus!=='place')return rooms.focus==='cloud'?'Тяни сетку под фото, чтобы повернуть плоскость':'Выбери пример для текущего кадра'
 if(three)return 'Укажи точку '+(picking.length+1)+' из '+(styleTool==='two'?2:3)
 if(styleTool==='region')return 'Обведи объект рамкой'
 if(styleTool.startsWith('zone'))return (styleTool==='zoneBlur'?'Размыть':'В фокус')+' · коснись детали или протяни рамку'
 if(pivotPicking>=0)return 'Укажи новое положение точки '+(pivotPicking+1)
 if($('zonePanel').open&&S.zones.length)return marks?'Тяни номер области, затем нажми «Подобрать»':'Нажми «Резкость», чтобы двигать области'
 if($('zonePanel').open)return 'Выбери «В фокус» или «Размыть»'
 if($('pivotPanel').open&&active().pins&&!hand)return marks?'Тяни опору или выбери её номер и коснись фото':'Нажми «Резкость», чтобы двигать опоры'
 return 'Касание переместит фокус на выбранную деталь'
}
function workflowUI(){
 const auto=workspace==='auto',labMode=workspace==='lab'
 $('autoPane').hidden=!auto
 $('expStart').hidden=!labMode
 const valid=tab==='color'||tab==='depth'||!!map
 wb.dataset.step=tab
 $('mapNotice').hidden=true
 $('workTitle').textContent=auto?(cityPlan?'Варианты фокуса':'Автоподбор'):({depth:'Карта глубины',focus:'Ручной фокус',lens:'Оптика',color:'Эффекты'})[tab]
 $('workSettings').textContent=!map?'Без глубины':(S.mini?S.focal+' мм · ƒ/'+S.aperture+' · 1∶'+Math.min(S.scale,safeScale(S,sceneRange(S,map))):'Свободная кривая · '+S.blur+' px')+(S.dual?' · A + B':'')
 $('intent').textContent=intentText()
 $('screen').setAttribute('aria-label',$('intent').textContent)
 press('resultView',!marks&&!before&&!showMap)
 press('grid',marks&&!before&&!showMap);press('showMap',showMap&&!before)
 showSelector('.tabs',!auto)
 showSelector('aside>.panel',!auto&&valid)
 showPart('needDepth',!auto&&!valid)
 showPart('signal',!auto&&tab==='depth')
 showPart('goLab',!labMode)
 $('goLab').textContent=({depth:'Источники и сравнение карт',focus:'Вторая плоскость и облако точек',lens:'Замер и настройка боке',color:map?'Форма боке и огни':'Создать карту глубины'})[tab]+' →'
 labNavigation()
 if(auto)autoState()
 else if(tab==='focus')workFocus(labMode)
 else if(tab==='depth')workDepth(labMode)
 else if(tab==='lens')workLens(labMode)
}
function setupWorkflow(){
 const assign=(room,selector,simple=false)=>show(selector,el=>{el.dataset.depthRoom=room;if(simple)el.dataset.simple=''})
 function show(selector,fn){for(const el of $$(selector))fn(el)}
 assign('sources','#depth>*')
 assign('cards','#lab,#depthInfo,#mapSave,#sourceBox')
 assign('cards','#lab',true)
 assign('ai','#models',true)
 assign('sources','#mapOpen,#invert,#mapOpen~p',true)
 assign('mix','#expertMix,#calcDense,#denseOptions,#sgmInfo,#repair')
 $('autoChoices').append($('cityPlan'))
 $('models').before($('lab'))
 $('miniInfo').prepend($('miniSliders'))
 window.addEventListener('DOMContentLoaded',()=>{const photo=$('landingPhoto')
  if(startQuery.has('guide'))return
  const previewURL=URL.createObjectURL(demoFile($('pragueImg').textContent,'prague.jpg'))
  photo.onload=photo.onerror=()=>URL.revokeObjectURL(previewURL)
  photo.src=previewURL})
 paintMode()
}
setupWorkflow()
