// Each source set owns its undo stack. Replacing it also forgets its redo branch.
const futureByStack=new WeakMap()
function redoSteps(){
 if(!futureByStack.has(historyList))futureByStack.set(historyList,[])
 return futureByStack.get(historyList)
}
function historyButtons(){
 $('undo').disabled=!historyList.length&&!(three&&picking.length)
 $('redo').disabled=!redoSteps().length||!!(three&&picking.length)
}
function snapshot(state=JSON.stringify(S)){
 if(!map)return {state,depth:null}
 // No full-size image or full-size map per step.
 const k=Math.min(1,160/Math.max(map.w,map.h))
 const w=Math.max(1,Math.round(k*map.w)),h=Math.max(1,Math.round(k*map.h))
 const data=new Uint8Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)data[y*w+x]=Math.round(255*bilinear(map,(x+.5)/w,(y+.5)/h))
 return {state,depth:{w,h,data}}
}
function remember(){
 const state=JSON.stringify(S)
 if(historyList.at(-1)?.state!==state)historyList.push(snapshot(state))
 if(historyList.length>35)historyList.shift()
 redoSteps().length=0
 historyButtons()
}
function restore(s){
 cityJob?.abort();autoPending=null;autoEditing=false
 const mask=marks&&!before&&!showMap,group=$('zonePanel').open
 S=s;initLab();three=pinning=before=false;picking=[];manualMap();updateMap()
 marks=mask&&!!map;showMap=!!map&&tab==='depth'&&workspace!=='auto'
 if(tab==='focus'&&workspace!=='auto'&&(workspace!=='lab'||rooms.focus==='place')){
  if(active().pins)hand=false
  $('pivotPanel').open=!!active().pins&&!group
  $('zonePanel').open=group
 }
 display();refresh()
}
function jumpStep(offset){
 clearPointers()
 const future=redoSteps(),target=historyList.length+offset
 if(!offset||target<0||target>historyList.length+future.length)return
 const all=[...historyList,snapshot(),...future.slice().reverse()]
 historyList.splice(0,historyList.length,...all.slice(0,target))
 future.splice(0,future.length,...all.slice(target+1).reverse())
 restore(JSON.parse(all[target].state))
}
$('undo').onclick=()=>{
 if(three&&picking.length){clearPointers();picking.pop();sync();overlay();return}
 jumpStep(-1)
}
$('redo').onclick=()=>jumpStep(1)
$('reset').onclick=()=>{
 $('timeline').close();clearPointers();remember()
 restore({...defaults(initial),stereo:sources.oppo?0:65})
}
function historyKey(e){
 if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.isContentEditable||e.target.matches?.('textarea,input:not([type=range]),select')||document.querySelector('dialog[open]'))return
 const k=e.key.toLowerCase()
 if(k!=='z'&&k!=='y'&&e.code!=='KeyZ'&&e.code!=='KeyY')return
 e.preventDefault()
 $(e.shiftKey||k==='y'||e.code==='KeyY'?'redo':'undo').click()
}
function stepName(s,prev){
 if(!prev)return 'Начало истории'
 const changed=(...keys)=>keys.some(k=>JSON.stringify(s[k])!==JSON.stringify(prev[k]))
 if(changed('zones'))return 'Области фокуса'
 if(changed('pins','reverse','strict','agreement',...Object.keys(mixNames)))return 'Карта глубины'
 if(changed('A','B','dual','active')){
  const p=s[s.active]
  return p.rule==='three'?'Плоскость по трём точкам':p.rule==='exclude'?'Отделение фона':p.pins?'Опоры и наклон':'Положение фокуса'
 }
 if(changed('haze','glow','detail','shadow'))return 'Свет и среда'
 if(changed('catEye','iris','blades','rotation','inputBlur'))return 'Форма боке'
 if(changed('paint','sat','contrast','warm','lights'))return 'Цвет и свет'
 if(changed('scale','anchors','front','rear'))return 'Масштаб и дистанции'
 return 'Оптика и боке'
}
let timelineRun=0
$('timeline').onclose=()=>{
 // A queued close can arrive after a new showModal() in the same frame.
 if($('timeline').open)return
 timelineRun++;$('steps').replaceChildren()
}
$('historyBtn').onclick=async()=>{
 clearPointers()
 const run=++timelineRun,here=historyList.length,list=$('steps')
 const entries=[...historyList,snapshot(),...redoSteps().slice().reverse()]
 const states=entries.map(row=>JSON.parse(row.state))
 const pic=readPixels(160),w=pic.width,h=pic.height,queue=[]
 list.replaceChildren()
 for(let i=entries.length-1;i>=0;i--){
  const s=states[i],b=document.createElement('button'),c=document.createElement('canvas')
  c.width=w;c.height=h;c.setAttribute('aria-hidden','true')
  const text=document.createElement('span'),info=document.createElement('small')
  text.textContent=(i===here?'Сейчас · ':i+' · ')+stepName(s,states[i-1])
  info.textContent=!entries[i].depth?'Без карты глубины':(s.mini?s.focal+' мм · ƒ/'+s.aperture+' · 1∶'+s.scale:'Свободная кривая · '+s.blur+' px')
  if(entries[i].depth){
   const [x,y]=s[s.active].pos
   info.textContent+=' · '+Math.round(100*x)+'%, '+Math.round(100*y)+'%'
  }
  text.append(info);b.append(c,text)
  b.setAttribute('aria-current',String(i===here))
  b.onclick=()=>{$('timeline').close();jumpStep(i-here)}
  list.append(b);queue.push({i,c})
 }
 $('timeline').showModal()
 list.querySelector('[aria-current=true]').scrollIntoView({block:'nearest'})
 queue.sort((a,b)=>Math.abs(a.i-here)-Math.abs(b.i-here))
 for(const {i,c} of queue){
  if(run!==timelineRun||!$('timeline').open)break
  try{
   const {out}=await compute({type:'render',src:pic.data,w,h,map:entries[i].depth,state:states[i]})
   c.getContext('2d').putImageData(new ImageData(out,w,h),0,0)
   c.dataset.ready='1'
  }catch{c.replaceWith('—')}
 }
}
