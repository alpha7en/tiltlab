function zoneActive(){
 return tab==='focus'&&map&&S.mini&&!S.dual&&$('zonePanel').open&&styleTool==='single'&&!pivotDiff&&pivotPicking<0&&!showMap&&!before
}
function zoneControls(){
 const panel=$('zonePanel'),list=$('zoneList'),zones=S.zones
 panel.hidden=!map
 if(!panel.open||tab!=='focus'||!map)return
 const ready=S.mini&&!S.dual,draw=styleTool==='zoneFocus'||styleTool==='zoneBlur'
 $('zoneBody').hidden=!ready
 $('zoneNote').textContent=!ready?'Выбери «Физическую оптику» и одну плоскость.':draw?
 'Коснись детали или обведи её прямоугольником. Можно добавить ещё. Нажми выбранную кнопку для выхода.':
 'Сначала отметь, что сохранить резким. Затем укажи отвлекающий фон. Вес ×3 повышает приоритет области.'
 if(!ready)return
 if(draw)$('probe').textContent=styleTool==='zoneBlur'?'На фото отметь фон для размытия.':'На фото отметь деталь для фокуса.'
 for(const id of ['zoneFocus','zoneBlur'])press(id,styleTool===id)
 $('zoneApply').disabled=$('zoneFlat').disabled=!zones.some(z=>!z.blur)

 const model=miniOptics(S,map)
 const stats=zoneReport(map,S)
 $('zoneQuality').textContent=!zones.length?'':(model.A.approx?'Угол вне модели':'Наклон объектива '+pivotFormat(model.A.angle)+'°')+' · '+stats.filter(r=>r.hit===1).length+' из '+zones.length+' без промахов'
 list.replaceChildren()
 zones.forEach((z,i)=>{
  const row=document.createElement('div'),name=document.createElement('span'),score=document.createElement('strong')
  const kind=z.blur?'Фон':'Фокус'
  name.textContent=(i+1)+' · '+kind
  name.style.color=z.blur?'#ff98ba':'#78e6cc'
  const r=stats[i]
  score.textContent=Math.floor(r.hit*100)+'%'
  score.title='Медиана радиуса '+pivotFormat(r.mid)+' · 90-й процентиль '+pivotFormat(r.p90)+' px / 1000'
  const btn=(text,label,fn)=>{
   const b=document.createElement('button')
   b.textContent=text;b.setAttribute('aria-label',label+' · область '+(i+1))
   b.onclick=()=>{remember();fn();sync();overlay()}
   return b
  }
  const weight=btn('×'+z.weight,'Изменить вес',()=>z.weight=z.weight===1?3:1)
  weight.setAttribute('aria-pressed',String(z.weight===3))
  row.append(name,score,weight,btn('×','Удалить',()=>zones.splice(i,1)))
  list.append(row)
 })
}
function zoneFinish(a,b){
 if(S.zones.length>=10){notify('Уже 10 областей. Удали одну или измени вес.');overlay();return}
 let [x,y]=a,[u,v]=b
 if(Math.abs(x-u)<.008&&Math.abs(y-v)<.008){u=x;v=y}
 remember()
 S.zones.push({box:[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)],blur:styleTool==='zoneBlur',weight:1})
 sync();overlay()
}
function paintZones(g,w,h){
 if(!zoneActive()&&!(tab==='focus'&&styleTool.startsWith('zone')&&!before&&!showMap))return
 if(!marks&&!styleTool.startsWith('zone'))return
 g.save()
 g.font='bold 26px system-ui';g.textAlign='center';g.textBaseline='middle'
 S.zones.forEach(({box,blur},i)=>{
  const [a,b,c,d]=gesture?.kind==='zone'&&gesture.index===i&&gesture.moved||box
  const color=blur?'#ff81ae':'#72ffe0'
  g.strokeStyle=g.fillStyle=color;g.lineWidth=3
  if(a===c&&b===d){g.beginPath();g.arc(a*w,b*h,10,0,7);g.stroke()}
  else g.strokeRect(a*w,b*h,(c-a)*w,(d-b)*h)
  const x=(a+c)*w/2,y=(b+d)*h/2
  g.beginPath();g.arc(x,y,18,0,7);g.fill()
  g.fillStyle='#13171a';g.fillText(String(i+1),x,y)
 })
 g.restore()
}
function zoneFit(tilt){
 try{
  const fit=fitZones(map,S,tilt)
  remember();resetTools();S.A=fit.A;S.lesson=null
  geometryVisible=showMap=before=false;marks=true;refresh()
  const missed=zoneReport(map,S).filter(r=>r.hit<1).length
  if(missed)notify('Часть целей не выполнена. Проверь проценты и веса.')
 }catch(e){notify(e.message)}
}
$('zonePanel').ontoggle=()=>{
 if(!$('zonePanel').open&&styleTool.startsWith('zone'))resetTools()
 if($('zonePanel').open)$('pivotPanel').open=false
 sync();overlay()
}
for(const id of ['zoneFocus','zoneBlur'])$(id).onclick=()=>{
 const exit=styleTool===id
 resetTools();geometryVisible=false
 if(!exit)styleTool=id
 focusView(true)
}
$('zoneApply').onclick=()=>zoneFit(true)
$('zoneFlat').onclick=()=>zoneFit(false)
function demoZones(){
 const zones=[[122,597,161,616],[345,526,382,545],[488,420,515,435],[307,282,349,312]]
 remember()
 Object.assign(S,{...defaults(),ai:100,sat:0,contrast:0,scale:28,scaleSet:true,lesson:null,
  zones:zones.map((box,i)=>({blur:i===3,weight:1,box:box.map((v,k)=>v/(k%2?840:1120))}))})
 $('guides').open=false;$('zonePanel').open=true
 selectTab('focus');zoneFit(true)
}
