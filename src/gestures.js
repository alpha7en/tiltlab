const pointers=new Map()
let gesture=null,pinch=null,gestureFrame=0
const frameNode=$('frame')
const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
function pair(){
 const [a,b]=pointers.values()
 return {gap:Math.max(1,distance(a,b)),center:framePoint({clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2})}
}
function startPinch(){
 cancelDraft()
 const {gap,center}=pair()
 pinch={gap,scale:view.scale,anchor:imagePoint(center)}
}
function cancelDraft(){
 cancelAnimationFrame(gestureFrame);gestureFrame=0
 const item=gesture
 gesture=null;dragging=false;rectStart=rectEnd=null;$('precision').hidden=true
 if(!item)return
 if(item.kind==='divider'&&item.changed)setDivider(item.divider)
 if(item.previewed){S[item.key]=item.original;refresh()}
 else overlay()
}
function clearPointers(){
 pointers.clear();pinch=null;cancelDraft()
}
function nearHandle(pt,r,points,threshold){
 const dist=([x,y])=>Math.hypot((x-pt[0])*r.width,(y-pt[1])*r.height)*view.scale
 let hit=-1,best=threshold
 points.forEach((p,i)=>{const d=dist(p);if(d<best){best=d;hit=i}})
 return hit
}
function hitKind(pt,e){
 const r=frameNode.getBoundingClientRect(),limit=e.pointerType==='mouse'?14:23
 if(view.pan||e.button===1)return {kind:'pan'}
 if(before)return {kind:'look'}
 if(showMap&&!pinning&&workspace!=='auto'&&(mode==='wipe'||mode==='bokeh')&&Math.abs(pt[0]-divider)*r.width*view.scale<limit)return {kind:'divider',divider}
 if(workspace==='auto'||showMap||tab!=='focus'||!map||pinning||workspace==='lab'&&rooms.focus!=='place')return {kind:'tap'}
 if(three||pivotPicking>=0)return {kind:'tap',precise:true}
 if(styleTool==='region'||styleTool.startsWith('zone'))return {kind:'box'}
 if(marks&&zoneActive()){
  const centers=S.zones.map(({box:[a,b,c,d]})=>[(a+c)/2,(b+d)/2])
  const index=nearHandle(pt,r,centers,limit)
  if(index>=0)return {kind:'zone',index,box:S.zones[index].box}
 }
 const p=active()
 if(marks&&p.pins&&$('pivotPanel').open&&!hand){
  const index=nearHandle(pt,r,p.pins,limit)
  if(index>=0)return {kind:'anchor',index,original:p,key:S.active}
 }
 if($('zonePanel').open||p.pins&&$('pivotPanel').open&&!hand)return {kind:'look'}
 return {kind:'focus',original:p,key:S.active}
}
// A solved plane keeps its constraint when a pin moves. A probe is free
// unless the user explicitly fitted all three. Older planes have no rule.
function movedPlane(p,index,pt){
 const pins=p.pins.slice();pins[index]=pt
 const rule=p.rule||'turn'
 let plane
 if(rule==='three')plane=pivotFit(map,pins)
 else if(rule==='exclude')plane=pivotExclude(map,S,pins,p.goal)
 else if(index===2)return {...p,pins}
 else if(rule==='fixed')plane={...p,pos:pins[0],pins}
 else if(rule==='flat')plane={...flatPlane(pins[0]),pins}
 else if(rule==='x'||rule==='y')plane=pivotAxis(map,pins,rule==='x'?0:1)
 else plane=pivotAt(map,pins,pivotBasis(map,p.pins).project(p))
 return {...plane,rule,goal:p.goal}
}
function shiftedBox(box,dx,dy){
 let [a,b,c,d]=box
 const x=bound(dx,-a,1-c),y=bound(dy,-b,1-d)
 return [a+x,b+y,c+x,d+y]
}
function dragPoint(item,pt){
 const [x,y]=item.original.pins[item.index]
 return [bound(x+pt[0]-item.pt[0]),bound(y+pt[1]-item.pt[1])]
}
function loupe(pt){
 const c=$('precision'),ctx=c.getContext('2d'),src=img,r=frameNode.getBoundingClientRect()
 const [x,y]=screenPoint(pt)
 const stage=$('stage').getBoundingClientRect()
 const d=Math.min(114,stage.width*.32,stage.height*.57)
 c.style.width=c.style.height=d+'px'
 c.style.left=(x<.5?stage.width-d-9:9)+'px'
 c.style.top=(y>.55?9:stage.height-d-9)+'px'
 ctx.fillStyle='#151619';ctx.fillRect(0,0,240,240)
 const size=d*src.naturalWidth/r.width/view.scale/2.8
 ctx.drawImage(src,src.naturalWidth*pt[0]-size/2,src.naturalHeight*pt[1]-size/2,size,size,0,0,240,240)
 ctx.beginPath()
 for(let j=0;j<4;j++){
  const a=j*Math.PI/2
  ctx.moveTo(120+Math.cos(a)*11,120+Math.sin(a)*11)
  ctx.lineTo(120+Math.cos(a)*38,120+Math.sin(a)*38)
 }
 ctx.lineWidth=7;ctx.strokeStyle='#101010';ctx.stroke()
 ctx.lineWidth=3;ctx.strokeStyle='#ffcf70';ctx.stroke()
 c.hidden=false
}
function gesturePreview(){
 gestureFrame=0
 const item=gesture
 if(!item||pinch||!item.changed)return
 const pt=imagePoint(framePoint(item.last)),kind=item.kind
 if(kind==='divider'){setDivider(pt[0]);return}
 if(kind==='pan'||kind==='look'||item.pan){
  if(item.scale>1)setWindow(item.scale,item.pt,framePoint(item.last))
  return
 }
 if(kind==='box'){rectStart=item.pt;rectEnd=pt;overlay();return}
 if(kind==='zone'){item.moved=shiftedBox(item.box,pt[0]-item.pt[0],pt[1]-item.pt[1]);overlay();return}
 let aim=pt
 if(kind==='focus'||kind==='anchor'){
  // Separation searches are expensive. During their drag show a precise
  // destination and do the constrained search once, on release.
  if(kind==='anchor')aim=dragPoint(item,pt)
  if(item.original.rule!=='exclude'||kind==='focus'){
   try{
    S[item.key]=kind==='anchor'?movedPlane(item.original,item.index,aim):{...item.original,pos:pt,shift:0,pins:undefined}
    item.previewed=true;dragging=true
    if(marks){display();pivotControls()}else refresh(true)
   }catch{ /* Reject the placement on release if it is still degenerate. */ }
  }
 }
 if(item.touch||item.original?.rule==='exclude')loupe(aim)
}
function endDraft(item,e){
 let pt=imagePoint(framePoint(e))
 const {kind,original,index}=item
 if(item.previewed)S[item.key]=original
 if(kind==='divider'){setDivider(pt[0]);return}
 if(kind==='pan'||item.pan||kind==='look'&&item.changed){
  if(item.scale>1)setWindow(item.scale,item.pt,framePoint(e))
  return
 }
 if(kind==='look'){if(!before)notify(intentText());return}
 if(kind==='zone'){
  if(!item.changed)return
  remember();S.zones[index].box=shiftedBox(item.box,pt[0]-item.pt[0],pt[1]-item.pt[1])
  sync();overlay();notify('Область перемещена. Нажми «Подобрать» для пересчёта.');return
 }
 if(kind==='anchor'){
  if(!item.changed)return
  try{pivotSet(movedPlane(original,index,dragPoint(item,pt)))}
  catch(err){refresh();notify(err.message)}
  return
 }
 if(kind==='box'){
  const [x,y]=item.pt,[x2,y2]=pt
  if(styleTool.startsWith('zone')){zoneFinish(item.pt,item.changed?pt:item.pt);return}
  if(Math.abs(x-x2)*view.scale<.024||Math.abs(y-y2)*view.scale<.024){notify('Протяни рамку от угла до угла');overlay();return}
  bindSuggest([Math.min(x,x2),Math.min(y,y2),Math.max(x,x2),Math.max(y,y2)]);return
 }
 commitPhotoPoint(pt)
}
frameNode.onpointerdown=e=>{
 if(!img||loading||e.button>1||pointers.has(e.pointerId))return
 if(e.isTrusted)frameNode.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,e)
 if(pointers.size>1){startPinch();return}
 const pt=imagePoint(framePoint(e))
 gesture={...hitKind(pt,e),pt,first:e,last:e,scale:view.scale,touch:e.pointerType!=='mouse',key:S.active}
}
frameNode.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 pointers.set(e.pointerId,e)
 if(pinch){
  if(pointers.size>=2){
   const {gap,center}=pair()
   setWindow(pinch.scale*gap/pinch.gap,pinch.anchor,center)
  }
  return
 }
 const item=gesture
 if(!item)return
 if(!item.changed&&distance(e,item.first)<(item.touch?5:2))return
 item.changed=true;item.last=e
 if(item.kind==='tap'&&item.scale>1&&!item.precise)item.pan=true
 if(!gestureFrame)gestureFrame=requestAnimationFrame(gesturePreview)
}
function finishGesture(e){
 if(!pointers.delete(e.pointerId))return
 if(pinch){
  if(pointers.size>=2)startPinch()
  else if(!pointers.size)pinch=null
  return
 }
 const item=gesture
 if(e.type!=='pointerup'||!item||item.key!==S.active){cancelDraft();return}
 cancelAnimationFrame(gestureFrame);gestureFrame=0
 gesture=null;dragging=false;rectStart=rectEnd=null;$('precision').hidden=true
 endDraft(item,e)
}
frameNode.onpointerup=frameNode.onpointercancel=frameNode.onlostpointercapture=finishGesture
frameNode.addEventListener('wheel',e=>{
 if(!e.ctrlKey&&!e.metaKey&&view.scale===1)return
 e.preventDefault()
 if(!pointers.size)zoomAround(view.scale*Math.exp(-e.deltaY*.003),framePoint(e))
},{passive:false})
window.addEventListener('blur',clearPointers)
window.addEventListener('orientationchange',clearPointers)
$('zoomStep').onclick=()=>zoomAround(view.scale<2?2:view.scale<4?4:view.scale<8?8:1)
$('zoomHome').onclick=()=>setWindow(1)
$('panMode').onclick=()=>{view.pan=!view.pan;zoomAround(view.scale)}
$('zoom').onclick=()=>setWindow(view.scale>1?1:3,pickPos||active().pos)
