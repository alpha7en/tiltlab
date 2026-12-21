// Compare immutable parameter patches on the current depth map. Only commit
// through Apply, and never export or store the source as part of a ballot.
const experimentDialog=$('experiments')
let trial=null,expSerial=0,expJob=null,expTimer=0
const ballots=[],sessionFrames=new WeakMap()
let frameCounter=0
function expDifference(t){
 const [a,b]=t.buffers,c=document.createElement('canvas')
 const w=c.width=a.width,h=c.height=a.height
 const d=a.getContext('2d').getImageData(0,0,w,h),other=b.getContext('2d').getImageData(0,0,w,h).data
 let sum=0
 for(let i=0;i<other.length;i+=4)for(let k=i;k<i+3;k++){
  const delta=Math.abs(d.data[k]-other[k]);sum+=delta;d.data[k]=4*delta
 }
 c.getContext('2d').putImageData(d,0,0)
 return {c,mean:sum/(w*h*3)}
}
function availableTrials(s,m){
 const specs=[]
 function add(key,title,limit,initial,unit,hint,options={}){
  const [min,max,step=1]=limit
  specs.push({key,title,min,max,step,initial,unit,hint,base:0,...options})
 }
 if(m&&s.mini){
  const max=safeScale(s,sceneRange(s,m))
  if(max>1)add('scale','Масштаб сцены',[1,max],Math.min(max,Math.max(2,s.scale)),'','Следи за мостовой по обе стороны от фокуса. При уменьшении виртуальной сцены объектив фокусируется ближе. Перспектива исходной фотографии сохраняется.',{base:1,format:v=>'1∶'+v,patch:v=>({scale:v,scaleSet:true})})
  add('aperture','Диафрагма',[.7,16,.1],s.aperture===8?2.8:s.aperture,'','Сравни границы резкости у мелких объектов. При открытии диафрагмы зона резкости сужается при том же положении плоскости.',{base:8,format:v=>'ƒ/'+v})
  const maxF=Math.min(105,Math.floor(1000/(1.15*Math.min(max,s.scale)*sceneRange(s,m).near)))
  if(maxF>=25&&s.scale<=max)add('focal','Фокусное расстояние',[14,maxF],Math.min(70,maxF),' мм','Здесь меняется расчёт пятна рассеяния. Кадр и перспектива зафиксированы, поэтому это не имитация смены точки съёмки.',{base:24})
  const a=s[s.active],pos=a.pos,[x,y]=pos,flat={...flatPlane(pos),shift:a.shift}
  const tilted=a.sx||a.sy?a:{...suggest(m,[x-.14,y-.14,x+.14,y+.14],pos).p,shift:a.shift}
  if(Math.hypot(tilted.sx,tilted.sy)>1&&!s.dual)add('tilt','Наклон плоскости',[0,100],100,'%','В обоих вариантах фокус на одной глубине у выбранной точки. Посмотри, захватывает ли резкость целый фасад или только несколько окон. При частичном наклоне опоры освобождаются.',{patch:v=>({[s.active]:v===100?tilted:{...flat,sx:tilted.sx*v/100,sy:tilted.sy*v/100},lesson:null}),format:v=>v?v+'% наклона':'Параллельно'})
 }
 if(m)add('haze','Воздушная перспектива',[-30,100],40,'%','Сравни дальние крыши с передним планом. Положительные значения добавляют холодную дымку по глубине. Отрицательные усиливают дальний контраст и могут затемнить тени. Это условная шкала.')
 add('paint','Окраска макета',[0,100],80,'%','Смотри на крыши и машины. Окраска усиливает приглушённые цвета и немного меняет полутона. Проверь, стало ли изображение казаться меньше или только ярче.')
 add('sat','Насыщенность',[-100,100],35,'','Чистая проверка насыщенности. Окраска макета и остальные параметры остаются одинаковыми в паре.')
 add('detail','Контраст мелких деталей',[-100,100],-65,'%','Следи за фактурой стен и разметкой. Отрицательные значения смягчают мелкие перепады яркости. Проверь, не потерялся ли главный объект.')
 add('shadow','Яркость теней',[-100,100],50,'%','Сравни тени под машинами и в арках. Меняется яркость тёмных участков. Геометрия теней и размер источника остаются прежними.')
 add('glow','Рассеяние света',[0,100],85,'%','Часть света из ярких областей переходит в мягкий ореол. Сравни края вывесок, блики и тёмные промежутки между ними.',{grid:true})
 if(m){
  add('lights','Усиление огней',[0,4,.25],1.5,' EV','Свет ярких деталей усиливается перед размытием. Смотри, не слились ли соседние фонари. Это компенсация для SDR, утраченные детали не восстанавливаются.',{grid:true})
  add('catEye','Боке «Кошачий глаз»',[0,100],95,'%','Сравни блики по центру и у углов. Внешняя часть зрачка ограничена сильнее у края. Сумма весов пятна сохраняется. Это приближение без профиля конкретного объектива.',{grid:true})
  add('blades','Лепестки диафрагмы',[5,11],6,'','Сравни контур нерезких источников с кругом. Поворот и число прямых граней задают форму апертуры. Маленькие пятна могут выглядеть одинаково.',{grid:true,format:v=>v?v+' граней':'Круг',patch:v=>v?{iris:'blades',blades:v}:{iris:'disk'}})
  add('inputBlur','Размытие исходника',[0,6,.1],2,' px','Радиус в пикселях на 1000 по длинной стороне. Из квадрата целевого радиуса вычитается квадрат заданного. Это оценка по всему кадру, уже размытые детали не станут резче.')
 }
 add('height','3D · высота камеры',[2,45],24,' м','Камера всё время смотрит на переход в 34 м по горизонтали. При подъёме горизонт уходит вверх, открываются крыши. Сравни читаемость масштаба машин при неизменной оптике.',{study:true,base:1.6})
 add('sun','3D · размер источника',[1,28],21,'°','На одной улице меняется только угловой диаметр светового диска. Посмотри на края теней деревьев и дома. Широкий источник создаёт более мягкую полутень.',{study:true,base:.5})
 add('reference','3D · карта против лучей',[0,1],1,'','A строится из одного кадра и его 8-битной карты. B усредняет 32 смещённых луча на пиксель. Увеличь край столба и кроны, где лучам из разных точек апертуры доступны разные части фона.',{study:true,fixed:true,format:v=>v?'32 луча':'Карта'})
 return specs
}
function expPatches(t){
 const v=[t.spec.base,t.value]
 if(t.reverse)v.reverse()
 return v.map(value=>({value,patch:t.spec.patch?t.spec.patch(value):{[t.spec.key]:value}}))
}
function expText(spec,v){return spec.format?spec.format(v):v.toLocaleString('ru')+spec.unit}
function expGridData(){
 const w=900,h=540,data=new Uint8ClampedArray(w*h*4)
 for(let i=0;i<w*h;i++)data[i*4+3]=255
 for(let j=0;j<5;j++)for(let i=0;i<7;i++){
  const x=54+132*i,y=50+110*j
  for(let b=-4;b<=4;b++)for(let a=-4;a<=4;a++)if(a*a+b*b<=13){
   const p=((y+b)*w+x+a)*4
   data[p]=j%2?255:240;data[p+1]=249;data[p+2]=j%2?217:255
  }
 }
 return {width:w,height:h,data}
}
function expFrameFit(){
 if(!trial||!experimentDialog.open)return
 const r=trial.image.width/trial.image.height,host=$('expStage'),w=Math.min(host.clientWidth,host.clientHeight*r)
 $('expFrame').style.width=w+'px';$('expFrame').style.height=w/r+'px'
}
new ResizeObserver(expFrameFit).observe($('expStage'))
function expDisplay(){
 const t=trial
 if(!t)return
 const c=$('expImage'),ctx=c.getContext('2d'),w=c.width,h=c.height
 const split=t.side==='split'
 $('expLine').hidden=!split;$('expLine').style.left=t.divider*100+'%'
 const diff=t.side==='diff'
 $('expA').hidden=diff||t.side==='b';$('expB').hidden=diff||t.side==='a'
 $('expDelta').hidden=true
 experimentDialog.querySelector('[data-side=diff]').hidden=t.blind
 $('expZoom').textContent=Number(t.zoom.toFixed(1)).toLocaleString('ru')+'×'
 $('expFrame').style.cursor=t.zoom>1?'grab':'zoom-in'
 for(const b of $$('[data-side]'))b.setAttribute('aria-pressed',String(b.dataset.side===t.side))
 if(!t.buffers)return
 const k=t.zoom,dx=bound(t.center[0]-.5/k,0,1-1/k)*w,dy=bound(t.center[1]-.5/k,0,1-1/k)*h
 $('expLocal').hidden=true
 const draw=i=>ctx.drawImage(t.buffers[i],dx,dy,w/k,h/k,0,0,w,h)
 if(diff){
  t.difference??=expDifference(t)
  ctx.drawImage(t.difference.c,dx,dy,w/k,h/k,0,0,w,h)
  $('expDelta').hidden=false
  $('expDelta').textContent='Разница RGB ×4. Чёрный означает совпадение. Среднее отклонение до усиления · '+t.difference.mean.toFixed(2)+' из 255.'
 }else if(!split)draw(t.side==='a'?0:1)
 else{
  draw(0);ctx.save();ctx.beginPath();ctx.rect(Math.round(t.divider*w),0,w,h);ctx.clip();draw(1);ctx.restore()
 }
 if(k>1&&t.map&&!t.grid&&!t.blind&&!t.spec.study){
  const reports=expPatches(t).map(({patch})=>focusPatch({...t.state,...patch},t.map,t.center,5))
  const [a,b,u,v]=reports[0].box
  ctx.save();ctx.lineWidth=2;ctx.shadowBlur=4;ctx.shadowColor='#000'
  ctx.strokeStyle=reports[0].jump>.09?'#ffc390':'#8bfbe1'
  ctx.strokeRect((a*w-dx)*k,(b*h-dy)*k,(u-a)*w*k,(v-b)*h*k);ctx.restore()
  $('expLocal').hidden=false
  $('expLocal').textContent='В рамке · '+reports.map((v,i)=>(i?'B ':'A ')+Math.round(v.share*100)+'% резко').join(' / ')+(reports[0].jump>.09?' · скачок глубины':'')
 }
}
function expBusy(message){
 $('expBusy').hidden=!message;$('expBusy').textContent=message||''
 for(const b of $$('[data-apply]'))b.disabled=!!message||trial.grid||!!trial.spec.study
 $('expReveal').disabled=!!message||!trial.vote.scale||!trial.vote.real
 for(const b of $$('.vote button'))b.disabled=!!message
}
function expSettings(){
 const t=trial,f=t.spec,s=$('expValue'),pair=expPatches(t)
 $('expMode').value=f.key
 $('expAdjust').hidden=t.judged||!!f.fixed
 $('expLabel').textContent='Вариант B'
 s.min=f.min;s.max=f.max;s.step=f.step;s.value=t.value
 s.style.setProperty('--pct',100*(t.value-f.min)/(f.max-f.min)+'%')
 $('expRead').textContent=expText(f,t.value)
 $('expLeft').textContent=expText(f,pair[0].value);$('expRight').textContent=expText(f,pair[1].value)
 $('expHint').textContent=f.hint
 $('expGrid').hidden=!f.grid
 $('expGrid').textContent=t.grid?'Вернуться к фотографии':'Проверить на огнях'
 $('expConfig').hidden=$('expActions').hidden=t.blind
 $('expActions').querySelector('.pair').hidden=!!f.study
 $('expTitle').textContent=f.study?'Модель улицы · 3D':'Лаборатория миниатюры'
 $('expBallot').hidden=!t.blind
 $('expResult').hidden=!t.judged
 $('expCSV').hidden=t.blind||!ballots.length
 $('expCSV').textContent='Скачать оценки CSV · '+ballots.length
 $('expFoot').textContent=f.study?'Учебная сцена · 40 мм, ƒ/2,8, масштаб 1∶32. К своему фото эти опыты не применяются.':t.grid?'Тестовая сетка с постоянным радиусом. Для применения вернись к фотографии.':'Коснись детали или разведи пальцы. В увеличении тяни фото для перемещения, а белую линию для сравнения. Правки нужно применить.'
}
function expRender(delay=0){
 const t=trial,run=++expSerial
 clearTimeout(expTimer);expJob?.abort()
 const ctl=expJob=new AbortController()
 $('expLocal').hidden=true;expSettings();expBusy('Считаю варианты…');$('expStats').textContent=''
 if(!delay){
  stopExpDrag();t.buffers=null
  const image=t.image=t.spec.study?{width:576,height:346}:t.grid?expGridData():t.photo
  $('expImage').width=image.width;$('expImage').height=image.height
  expFrameFit();expDisplay()
 }
 expTimer=setTimeout(async()=>{
  const {width:w,height:h,data}=t.image,items=expPatches(t),buffers=[],metrics=[]
  try{
   for(const {patch} of items){
    const s={...t.state,...patch},key=String(t.grid)+JSON.stringify(patch)
    let m=t.map
    if(t.grid){
     m={w:4,h:4,data:new Uint8Array(16)}
     Object.assign(s,{mini:false,depth:true,dual:false,A:{...flatPlane([.5,.5]),shift:100},B:flatPlane([.5,.5]),aperture:2.8,fade:20,curve:100,near:100,far:100,blur:31,occlusion:100,lights:t.spec.key==='lights'?s.lights:4,inputBlur:0,haze:0,sat:0,contrast:0,warm:0,paint:0,detail:0,shadow:0})
    }else if(!t.spec.study&&m&&s.mini)metrics.push(miniStats(s,m))
    let c=t.cache.get(key)
    if(!c){
     const request=t.spec.study?{type:'street',key:t.spec.key,value:patch[t.spec.key]}:{type:'render',src:data,w,h,map:m,state:s}
     const {out,horizon,depression}=await compute(request,[],ctl.signal)
     if(run!==expSerial)return
     c=document.createElement('canvas');c.width=w;c.height=h;c.horizon=horizon;c.depression=depression
     c.getContext('2d').putImageData(new ImageData(out,w,h),0,0)
     if(t.cache.size>=4)t.cache.delete(t.cache.keys().next().value)
     t.cache.set(key,c)
    }
    buffers.push(c)
   }
   if(run!==expSerial)return
   t.buffers=buffers;t.difference=null;expDisplay();expBusy('')
   const identical=items[0].value===items[1].value
   $('expStats').textContent=identical?'Значения совпадают. Измени параметр B.':metrics.length?'В резкости по оптике · '+metrics.map((v,i)=>(i?'B ':'A ')+(100*v.sharp).toFixed(1)+'%').join('  /  ')+(metrics.some(v=>v.approx)?' · приближение':'')+(metrics.some(v=>v.clip>.04)?' · часть пятен достигла предела':''):''
   if(t.spec.study){
    $('expStats').textContent=t.spec.key==='height'?buffers.map((c,i)=>(i?'B · ':'A · ')+'вниз '+c.depression.toFixed(1)+'°, горизонт '+(c.horizon<0?'выше кадра':Math.round(c.horizon*100)+'% от верха')).join(' / '):'Высота 18 м · 32 луча на пиксель · '+(t.spec.key==='sun'?'упрощённые тени на земле':'фокус на переходе')
   }
   if(identical)for(const b of $$('[data-apply]'))b.disabled=true
  }catch(e){if(run===expSerial)expBusy(e.message)}
 },delay)
}
function expChoose(spec,blind=false){
 const t=trial
 Object.assign(t,{spec,value:spec.initial,grid:false,reverse:blind&&Math.random()<.5,blind,judged:false,vote:{},side:'split',divider:.5,center:[.5,.5],zoom:1})
 for(const b of $$('.vote button'))b.setAttribute('aria-pressed','false')
 experimentDialog.querySelector('.expPanel').scrollTop=0
 expRender()
}
function openExperiments(name){
 if(!img||loading||exporting||experimentDialog.open)return
 clearPointers()
 if(cityJob||currentAI||completing){notify('Дождись завершения расчёта');return}
 if(!sessionFrames.has(img))sessionFrames.set(img,++frameCounter)
 const state=JSON.parse(JSON.stringify(S)),options=availableTrials(state,map)
 trial={state,map,source:img,photo:readPixels(innerWidth<760?900:1200),options,cache:new Map()}
 $('expMode').replaceChildren(...options.map(f=>new Option(f.title,f.key)))
 experimentDialog.showModal()
 expChoose(options.find(f=>f.key===name)||options[0])
}
experimentDialog.onclose=()=>{
 if(experimentDialog.open)return
 expSerial++;clearTimeout(expTimer);expJob?.abort();trial=null;stopExpDrag()
 $('expImage').width=1;$('expImage').height=1
}
$('expStart').onclick=()=>openExperiments()
$('pupilTest').onclick=()=>{openExperiments('catEye');if(trial)$('expGrid').click()}
$('expMode').onchange=e=>expChoose(trial.options.find(f=>f.key===e.target.value))
$('expValue').oninput=e=>{trial.value=+e.target.value;expRender(125)}
$('expGrid').onclick=()=>{trial.grid=!trial.grid;trial.center=[.5,.5];trial.zoom=1;expRender()}
for(const b of $$('[data-side]'))b.onclick=()=>{trial.side=b.dataset.side;expDisplay()}
const expFrame=$('expFrame'),expPointers=new Map()
let expDrag=null
function stopExpDrag(){expPointers.clear();expDrag=null}
function expWindow(){return windowAt(trial.zoom,trial.center,[.5,.5])}
function expMove(scale,anchor,target){
 const v=windowAt(scale,anchor,target)
 trial.zoom=v.scale;trial.center=imagePoint([.5,.5],v)
 expDisplay()
}
$('expZoom').onclick=()=>expMove(trial.zoom<2?2:trial.zoom<4?4:1,trial.center,[.5,.5])
function expPairPosition(){
 const [a,b]=expPointers.values()
 return {gap:Math.max(1,distance(a,b)),pt:framePoint({clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2},expFrame.getBoundingClientRect())}
}
expFrame.onpointerdown=e=>{
 if(!trial?.buffers||expPointers.size>=2||e.button!==0)return
 if(e.isTrusted)expFrame.setPointerCapture(e.pointerId)
 expPointers.set(e.pointerId,e)
 if(expPointers.size===2){
  const {gap,pt}=expPairPosition()
  expDrag={kind:'pinch',gap,anchor:imagePoint(pt,expWindow()),scale:trial.zoom}
  return
 }
 const r=expFrame.getBoundingClientRect(),pt=framePoint(e,r)
 const split=trial.side==='split'&&(trial.zoom===1||Math.abs(pt[0]-trial.divider)*r.width<=23)
 expDrag={start:e,kind:split?'split':'pan',anchor:imagePoint(pt,expWindow())}
}
expFrame.onpointermove=e=>{
 const d=expDrag
 if(!d||!expPointers.has(e.pointerId)||!trial)return
 expPointers.set(e.pointerId,e)
 if(d.kind==='pinch'){
  const {gap,pt}=expPairPosition()
  expMove(d.scale*gap/d.gap,d.anchor,pt)
  return
 }
 if(!d.moved&&distance(e,d.start)<4)return
 d.moved=true
 const pt=framePoint(e,expFrame.getBoundingClientRect())
 if(d.kind==='pan')expMove(trial.zoom,d.anchor,pt)
 else{trial.divider=bound(pt[0],.02,.98);expDisplay()}
}
expFrame.onpointerup=e=>{
 if(!expDrag||!expPointers.has(e.pointerId)||!trial)return
 if(expDrag.kind!=='pinch'&&!expDrag.moved){
  const pt=framePoint(e,expFrame.getBoundingClientRect())
  trial.center=pt;trial.zoom=trial.zoom===1?3:1;expDisplay()
 }
 stopExpDrag()
}
expFrame.onpointercancel=expFrame.onlostpointercapture=e=>{
 if(expPointers.has(e.pointerId))stopExpDrag()
}
for(const b of $$('[data-apply]'))b.onclick=()=>{
 const t=trial
 if(!t||!t.buffers||t.blind||t.grid||t.spec.study||b.disabled)return
 if(t.source!==img||t.map!==map||JSON.stringify(t.state)!==JSON.stringify(S)){
  experimentDialog.close();notify('Кадр изменился. Открой сравнение ещё раз.');return
 }
 const patch=expPatches(t)[+b.dataset.apply].patch
 experimentDialog.close()
 if(JSON.stringify({...S,...patch})!==JSON.stringify(S)){remember();Object.assign(S,patch)}
 resetTools();marks=before=showMap=geometryVisible=false;refresh()
 if(tab==='color')effectRoom(['glow','shadow','detail','haze'].includes(t.spec.key))
 notify(t.spec.title+' · применён '+(b.dataset.apply==='0'?'A':'B'))
}
$('expBlind').onclick=()=>{
 const choices=trial.options.filter(f=>!f.study&&f!==trial.spec&&f.initial!==f.base)
 expChoose(choices[Math.floor(Math.random()*choices.length)],true)
}
for(const group of $$('.vote'))for(const b of group.children)b.onclick=()=>{
 trial.vote[group.dataset.vote]=b.textContent
 for(const el of group.children)el.setAttribute('aria-pressed',String(el===b))
 expBusy('')
}
$('expReveal').onclick=()=>{
 const t=trial
 if(!t?.blind||$('expReveal').disabled)return
 t.blind=false;t.judged=true
 const [a,b]=expPatches(t)
 ballots.push([ballots.length+1,sessionFrames.get(t.source),t.spec.key,a.value,b.value,t.vote.scale,t.vote.real,t.photo.width,t.photo.height])
 $('expResult').textContent='Больше похоже на макет · '+t.vote.scale+' / Естественнее · '+t.vote.real
 expSettings();expDisplay();experimentDialog.querySelector('.expPanel').scrollTop=0
}
$('expCancel').onclick=()=>expChoose(trial.options[0])
$('expCSV').onclick=()=>{
 const rows=[['trial','frame','parameter','A','B','miniature','natural','preview_width','preview_height'],...ballots]
 saveFile(new Blob(['\uFEFF'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'tiltlab-ratings.csv')
}
function effectRoom(air){
 press('effectTone',!air);press('effectAir',air)
 $('effectColor').hidden=air;$('effectLight').hidden=!air
}
$('effectTone').onclick=()=>effectRoom(false)
$('effectAir').onclick=()=>effectRoom(true)
$('airReset').onclick=()=>{
 if(!S.haze&&!S.detail&&!S.glow&&!S.shadow)return
 remember();Object.assign(S,{haze:0,detail:0,glow:0,shadow:0});refresh()
}
$('openExperiment').onclick=()=>openExperiments($('effectLight').hidden?'paint':map?'haze':'glow')
