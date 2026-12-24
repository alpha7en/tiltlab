'use strict';
const $=id=>document.getElementById(id), $$=sel=>[...document.querySelectorAll(sel)];
const gallery=@@GALLERY@@;
const flatPlane=pos=>({sx:0,sy:0,shift:0,pos:[...pos]});
const defaults=(pos=[.5,.5])=>({zones:[],anchors:null,paint:0,lights:0,mini:true,focal:40,scale:48,front:12,rear:180,A:flatPlane(pos),B:flatPlane([.3,.8]),dual:false,active:'A',guard:true,depth:true,aperture:2.8,fade:24,near:92,far:78,curve:110,blur:19,occlusion:96,iris:'disk',blades:7,rotation:0,catEye:0,inputBlur:0,haze:0,detail:0,shadow:0,glow:0,sat:5,contrast:2,warm:0,oppo:80,stereo:65,sgm:0,filled:0,reveal:0,strict:false,agreement:false,ai:55,ai3:55,aif:55,external:55,stack:60,manual:75,reverse:false,pinZ:80,pins:[]});
const sessions=new Map();
let sources={},initial=[.5,.5],sampleId=0,picking=[],pinning=false,neural=null;
const active=()=>S[S.active];
const mixNames={oppo:'Заводская OPPO',stereo:'Стерео по точкам',filled:'Заполнение ИИ',sgm:'Плотная SGM',ai:'V2 Q8',ai3:'V3 Small',aif:'V2 FP32',external:'Своя карта',stack:'Фокус-серия',manual:'Ручная карта'};
let originalJPEG=null,seriesReport=[];
let S=defaults(),map=null,img=null,preview=null,painted=null,fileName='',historyList=[],tab='focus',before=false,marks=false,showMap=false,three=false,dragging=false,showTimer,toastTimer,exportURL,exportFile;
let rev=0,drawn=0,busy=false,loading=false,job=null,exporting=false,ready=false;
const workerText=$('workerCode').textContent;
const workerURL=URL.createObjectURL(new Blob([workerText],{type:'text/javascript'}));
function compute(msg,transfer=[],signal){
 return new Promise((resolve,reject)=>{
  let worker,timeout;
  function end(result,err){clearTimeout(timeout);worker?.terminate();err?reject(new Error(err)):resolve(result)}
  try{
   worker=new Worker(workerURL);
   signal?.addEventListener('abort',()=>end(null,'Отменено'),{once:true});
   worker.onmessage=({data:d})=>{
    if('progress' in d){$('progress').value=d.progress;return}
    end(d,d.error);
   };
   worker.onerror=e=>end(null,e.message||'Браузер не запустил обработчик. Открой файл в Chrome.');
   timeout=setTimeout(()=>end(null,'Слишком долго. Попробуй меньший размер.'),msg.exporting?240000:20000);
   worker.postMessage(msg,transfer);
  }catch(e){end(null,e.message)}
 })
}
function notify(text){
 $('toast').hidden=false;$('toast').textContent=text;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4200)
}
function reportStatus(text){$('loading').hidden=!text;$('loading').textContent=text||''}
function press(id,v){$(id).setAttribute('aria-pressed',String(v))}
function selectTab(id){
 clearPointers()
 hand=false
 if(tab!==id){
  if(id==='focus'&&workspace==='lab')rooms.focus='place'
  if(id==='lens')rooms.lens='lens'
  if(id==='depth'&&workspace==='lab')rooms.depth=map?'cards':'ai'
  geometryVisible=false
 }
 if(tab!==id&&tab==='lens'){$('inspectBlur').open=false;scanPoint=null;loadAnchors();$('measureBox').open=false}
 tab=id;resetTools();marks=id==='focus'&&!!map;showMap=id==='depth'&&!!map;
 if(id==='depth'){chosen=right='final';left='photo';mode='wipe'}
 if(id!=='depth')pickPos=null;
 if(innerWidth<=760&&innerHeight<600&&ready&&!loading){const a=document.querySelector('aside');window.scrollTo?.({top:Math.max(0,a.offsetTop-document.querySelector('.studio').offsetHeight+35),behavior:'instant'})}
 $$('.panel').forEach(n=>n.hidden=n.id!==id);
 $$('[data-tab]').forEach(n=>n.setAttribute('aria-pressed',n.dataset.tab===id));
 three=pinning=false;picking=[];before=false;sync();display();
 document.querySelector('aside').scrollTop=0
}
$$('[data-tab]').forEach(n=>n.onclick=()=>routeTab(n.dataset.tab));
const controls=[
 ['mini','scale','Уменьшить сцену в',1,250,' раз'],['mini','focal','Фокусное расстояние',14,105,' мм'],
 ['metric','front','Ближний план',1,60,' м'],['metric','rear','Дальний план',65,1500,' м',5],
 ['focus','sx','Наклон X',-300,300,'%',.5],['focus','sy','Наклон Y',-300,300,'%',.5],['focus','shift','Сдвиг по глубине',-100,100,'%',.1],
 ['focus','aperture','Диафрагма',.7,16,'',.1],
 ['lens','blur','Радиус боке',0,42,' px'],['lens','near','Ближний план',0,100,'%'],['lens','far','Дальний план',0,100,'%'],['lens','fade','Длина перехода',1,100,'%'],['lens','curve','Степень кривой',25,300,'%'],['lens','occlusion','Перекрытие планов',0,100,'%'],
 ['lens','reveal','Фон за контуром',0,100,'%'],['lens','lights','Световые блики',0,4,' EV',.25],['color','paint','Окраска макета',0,100,'%'],['color','sat','Насыщенность',-100,100,''],['color','contrast','Контраст',-50,60,''],['color','warm','Температура',-80,80,''],
 ['pupil','blades','Число лепестков',5,11,''],['pupil','rotation','Поворот диафрагмы',0,90,'°'],['pupil','catEye','Кошачий глаз',0,100,'%'],['pupil','inputBlur','Радиус исходника',0,6,' px',.1],
 ['air','haze','Дымка по глубине',-30,100,'%'],['air','detail','Контраст деталей',-100,100,'%'],['air','shadow','Яркость теней',-100,100,'%'],['air','glow','Рассеяние света',0,100,'%'],
 ['pin','pinZ','Близость опоры',0,100,'%'],
 ...Object.entries(mixNames).map(([id,title])=>['mix',id,title,0,100,''])
];
function updateMap(){
 if(!Object.keys(mixNames).some(k=>sources[k]&&S[k]>0)){
  const k=Object.keys(mixNames).find(k=>sources[k]);if(k)S[k]=100;
 }
 map=fuse(sources,S);S.depth=!!map
 if(map&&S.mini&&!S.scaleSet){S.scale=tuneScale(S,map);S.scaleSet=true}
}
for(const [group,id,label,min,max,unit,step=1] of controls){
 const wrap=document.createElement('label');wrap.className='control';wrap.id='wrap'+id;
 wrap.innerHTML='<div class="sliderHead"><span>'+label+'</span><output id="val'+id+'"></output></div><input aria-label="'+label+'" type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'">';
 $(id==='aperture'?'stop':group+'Sliders').append(wrap);
 const input=$(id);let editing=false;
 function set(v,quick){
  if(id in active()){active()[id]=v;delete active().pins;delete active().rule;delete active().goal;choice=selection=null}else S[id]=v;
  if(group==='mix'){chosen=right='final';mode='solo';marks=false;showMap=true;
   if(!Object.keys(mixNames).some(k=>sources[k]&&S[k]>0)){S[id]=1;notify('Оставь хотя бы один источник глубины')}
   updateMap()
  }
  refresh(quick)
 }
 input.oninput=()=>{if(!editing)remember();editing=true;set(+input.value,true)};
 input.onchange=()=>{editing=false;refresh()};
 $('val'+id).ondblclick=e=>{e.preventDefault();remember();set(id in active()?0:defaults()[id],false)};
}
for(const [txt,blur,near,far,fade,aperture,curve] of [['Мягко',10,78,65,32,4,125],['Портрет',21,68,100,22,2.4,105]]){
 const b=document.createElement('button');b.textContent=txt;
 b.onclick=()=>{remember();Object.assign(S,{blur,near,far,fade,aperture,curve});refresh()};$('presets').append(b)
}
function sync(){
 for(const [group,id,,min,max,unit] of controls){
  const el=$(id),v=id in active()?active()[id]:S[id];el.value=v;
  el.style.setProperty('--pct',100*(v-min)/(max-min)+'%');
  $('val'+id).textContent=(id==='aperture'?'ƒ/':'')+Number(v.toFixed(2))+unit;
  if(group==='mix')$('wrap'+id).hidden=!sources[id];
 }
 $('iris').value=S.iris;
 $('wrapblades').hidden=$('wraprotation').hidden=S.iris!=='blades'
 $('haze').disabled=!map
 $('airNote').textContent=map?'Дымка сильнее вдали. Отрицательные значения усиливают контраст дальнего плана. Рассеяние смягчает яркие огни.':'Для дымки нужна карта глубины. Остальные эффекты доступны сразу.'
 $('focusSliders').style.opacity=map?'1':'.45';
 for(let k of ['sx','sy','shift','aperture','planeB','flat','blur','near','far','curve','fade','occlusion','reveal','iris'])$(k).disabled=!map;
 $('needDepth').hidden=!!map;
 for(let [id,v] of Object.entries({planeA:S.active==='A',planeB:S.active==='B',grid:marks,showMap,compare:before,three,pin:pinning,invert:S.reverse}))press(id,v);
 $('dropB').hidden=!S.dual;$('planeB').textContent=(S.dual?'':'+ ')+'Плоскость B';
 $('three').disabled=$('grid').disabled=$('showMap').disabled=$('mapSave').disabled=!map;
 $('invert').hidden=!sources.external;$('factory').disabled=!sources.oppo;
 historyButtons()
 const keys=Object.keys(mixNames).filter(k=>sources[k]&&S[k]);
 $('depthLabel').textContent=keys.length>1?'Гибрид · '+keys.length+(keys.length>=5?' источников':' источника'):keys.length?mixNames[keys[0]]:'Нужна карта глубины';
 $('finish').hidden=!(marks||before||showMap);
 $('quality').textContent=map?map.w+' × '+map.h:'';
 $('probe').textContent=!map?'Добавь глубину во вкладке «Глубина».':three?'Коснись фото · точка '+(picking.length+1)+' из 3':S.active+'  ·  Близость '+(median(map,...active().pos,false)*100+active().shift).toFixed(1)+'%  ·  Тяни сетку для наклона';
 $('depthInfo').textContent=sources.stereo?'Стерео · '+sources.stereo.count+' совпадений. Покрытие '+sources.stereo.coverage+'% при уверенности > 10%. В пропусках используется базовая карта.':map?'Белый цвет обозначает ближайшие объекты.':'Загрузи карту, оцени глубину нейросетью или задай опоры ниже.';
 $('weights').textContent=map?'Веса нормируются для каждого пикселя с учётом уверенности. Ноль выключает источник.':'';
 $('radiusNote').textContent=img?'Предел радиуса на экспорте · '+radiusScale(...dimensions(6144),S).toFixed(1)+' px':'';
 press('guard',S.guard);$('guard').hidden=!sources.oppo;
 $('guard').textContent=S.guard?'Защита OPPO включена':'Обычное смешивание';
 $('weights').textContent=S.guard&&sources.oppo&&S.oppo?'Стерео корректирует OPPO локально. Сила зависит от отношения весов стерео и OPPO до 1. Вклад других карт снижается при расхождении.':'Веса нормируются с учётом опоры. При пропусках используется базовая карта.';
 panelState();miniUpdate();plot();readBlur();guideUI();cityControls();pivotControls();zoneControls();workflowUI()
 $('focusCriterion').textContent=S.mini?'Физическая оптика · ƒ/'+S.aperture+' · бирюза при радиусе < 0,6 px на 1000. Для большей глубины резкости увеличь число ƒ в «Оптике».':'Свободная кривая · бирюза при радиусе < 0,6 px на 1000. Порог влияет только на подсветку.'
 $('wrapaperture').querySelector('span').textContent=S.mini?'Диафрагма':'Переход · условная диафрагма'
}
let alongHeight=false
function profileAxis(vertical){
 alongHeight=vertical;press('plotX',!vertical);press('plotY',vertical);plot()
}
$('plotX').onclick=()=>profileAxis(false)
$('plotY').onclick=()=>profileAxis(true)
function plot(){
 const c=$('plot'),g=c.getContext('2d')
 if(!map||tab!=='focus'||!$('volume').open)return
 const H=map.h>map.w&&!alongHeight?580:410
 if(c.height!==H)c.height=H
 g.clearRect(0,0,720,H)
 const rad=Number($('angleView').value)*Math.PI/180,co=Math.cos(rad),si=Math.sin(rad)
 // Orthonormal rotation of the photo. Depth has a relative, non-metric scale.
 const width=alongHeight?map.h:map.w,height=alongHeight?map.w:map.h
 const depth=.56*Math.max(width,height)
 const scale=Math.min(540/width,(H-96)/(height*co+depth*si))
 const at=(x,y,z)=>[360+((alongHeight?y:x)-.5)*width*scale,H/2+(((alongHeight?1-x:y)-.5)*height*co-(z-.5)*depth*si)*scale]
 g.fillStyle='#c2c7d4';g.font='22px sans-serif';g.textAlign='center'
 g.fillText(alongHeight?'Верх':'Лево',46,H/2+7);g.fillText(alongHeight?'Низ':'Право',674,H/2+7)
 g.fillText(rad>1.56?'Ближе':(alongHeight?'Справа':'Верх фото')+(rad?' · ближе':''),360,28)
 g.fillText(rad>1.56?'Дальше':(alongHeight?'Слева':'Низ фото')+(rad?' · дальше':''),360,H-12)
 g.textAlign='start'
 const ps=S.dual?['A','B']:['A'];
 const test=radiusAt(S,map);const coeff=ps.map(k=>plane(S[k],map));
 const step=Math.max(map.w,map.h)/100
 for(let y=.5*step/map.h;y<1;y+=step/map.h)for(let x=.5*step/map.w;x<1;x+=step/map.w){
  let z=bilinear(map,x,y),[i,j]=at(x,y,z);
  const focused=isSharp(test(x,y,z));
  const k=4*(Math.floor(y*preview.height)*preview.width+Math.floor(x*preview.width)),px=preview.data;
  g.fillStyle=focused?'#8be8ce':'rgb('+px[k]+','+px[k+1]+','+px[k+2]+')';g.fillRect(i-2,j-2,4,4)
 }
 ps.forEach((key,k)=>{
  let [a,b,c]=coeff[k],p=(x,y)=>at(x,y,a+b*x+c*y);
  const color=key==='A'?'#ffbf50':'#93aaff';
  g.strokeStyle=color;g.fillStyle=color+'21';g.lineWidth=S.active===key?2.5:1;
  g.beginPath();g.moveTo(...p(0,0));for(let xy of [[1,0],[1,1],[0,1]])g.lineTo(...p(...xy));g.closePath();g.fill();
  for(let j=0;j<=6;j++){
   g.moveTo(...p(j/6,0));g.lineTo(...p(j/6,1));g.moveTo(...p(0,j/6));g.lineTo(...p(1,j/6))
  }
  g.stroke();g.fillStyle=color;g.beginPath();g.arc(...p(...S[key].pos),10,0,Math.PI*2);g.fill();
  g.font='bold 25px sans-serif';g.fillText(key,18+34*k,34)
 })
}
let tiltDrag;
$('plot').onpointerdown=e=>{if(!map)return;remember();tiltDrag=[e.clientX,e.clientY,active().sx,active().sy];$('plot').setPointerCapture(e.pointerId)};
$('plot').onpointermove=e=>{
 if(!tiltDrag)return;
 const [x,y,b,c]=tiltDrag,limit=v=>Math.min(300,Math.max(-300,Math.round(v*2)/2));
 const dx=(e.clientX-x)*.45,dy=(e.clientY-y)*.6
 active().sx=limit(b+(alongHeight?dy:dx));active().sy=limit(c+(alongHeight?dx:-dy));refresh(true)
};
$('plot').onpointerup=$('plot').onpointercancel=$('plot').onlostpointercapture=()=>{if(tiltDrag){tiltDrag=null;delete active().pins;delete active().rule;delete active().goal;resetTools();refresh()}};
function overlay(){
 if(!preview)return;
 const can=$('overlay'),cw=can.width=$('frame').clientWidth*2,ch=can.height=$('frame').clientHeight*2,w=cw*view.scale,h=ch*view.scale;
 if(before||!map&&!pinning)return;
 const g=can.getContext('2d');g.translate(cw*view.x,ch*view.y);g.lineWidth=3;g.shadowBlur=5;g.shadowColor='black';
 function dot([x,y],label,color){
  g.strokeStyle=color;g.fillStyle=color;g.beginPath();g.arc(x*w,y*h,17,0,Math.PI*2);g.stroke();
  g.beginPath();g.arc(x*w,y*h,4,0,Math.PI*2);g.fill();g.font='bold 26px system-ui';g.lineWidth=5;g.strokeStyle='#111a';
  const dx=(x*w+cw*view.x>cw-60?-39:22),dy=(y*h+ch*view.y<40?31:-12);g.strokeText(label,x*w+dx,y*h+dy);g.fillText(label,x*w+dx,y*h+dy)
 }
 if(tab==='lens'&&$('inspectBlur').open&&map&&!showMap&&!marks){
  const pt=scanPoint||active().pos,[x,y]=pt,vert=$('traceAxis').value==='y';
  g.strokeStyle='white';g.lineWidth=2;g.setLineDash([9,8]);g.beginPath()
  g.moveTo(vert?x*w:0,vert?0:y*h);g.lineTo(vert?x*w:w,vert?h:y*h);g.stroke();g.setLineDash([])
  dot(pt,'','#fff');return
 }
 if(tab==='lens'&&S.mini&&$('measureBox').open&&map&&!showMap&&!marks){
  draft.forEach((pt,i)=>{if(pt)dot(pt,String(i+1),i?'#8bdcff':'#ffbf50')})
  if(targetAnchor>=0)return
 }
 if(showMap&&map){
  if(mode==='wipe'||mode==='bokeh'){g.strokeStyle='white';g.beginPath();g.moveTo(divider*w,0);g.lineTo(divider*w,h);g.stroke();g.fillStyle='white';g.beginPath();g.arc(divider*w,ch*(.5-view.y),19,0,7);g.fill();g.fillStyle='#17181b';g.font='bold 24px sans-serif';g.fillText('↔',divider*w-12,ch*(.5-view.y)+8)}
  if(pickPos&&!pinning)dot(pickPos,'','#fff');
  if(!pinning)return
 }
 if(!showMap)drawCity(g,w,h)
 if(tab==='focus'&&active().pins&&marks&&!three&&$('pivotPanel').open&&!showMap){
  const [a,b]=active().pins
  if($('patchPanel').open){
   g.save();g.strokeStyle='#fff';g.lineWidth=2
   for(const pt of active().pins){
    const {box:[x,y,u,v],jump}=focusPatch({...S,A:active(),dual:false},map,pt,+$('patchSize').value)
    g.strokeStyle=jump>.09?'#ffb07a':'#91fae2'
    g.strokeRect(x*w,y*h,(u-x)*w,(v-y)*h)
   }
   g.restore()
  }
  g.save();g.strokeStyle='#fff9';g.setLineDash([9,9]);g.beginPath()
  g.moveTo(a[0]*w,a[1]*h);g.lineTo(b[0]*w,b[1]*h);g.stroke();g.restore()
 }
 paintZones(g,w,h)
 if(tab==='focus'&&(rectStart||selection)){
  const [a,b,c,d]=rectStart?[...rectStart,...rectEnd]:selection;
  g.strokeStyle='#ffc260';g.setLineDash([10,6]);g.strokeRect(a*w,b*h,(c-a)*w,(d-b)*h);g.setLineDash([])
 }
 if(pinning)S.pins.forEach(p=>dot(p,p[2]+'%','#fff'));
 else if(three)picking.forEach((pt,i)=>dot(pt,i+1,'white'));
 else if(tab==='focus'&&active().pins&&marks&&$('pivotPanel').open)active().pins.forEach((p,i)=>dot(p,i+1,i===2&&active().rule!=='three'?'#fff':'#ffbf50'));
 else if(zoneActive()&&S.zones.length&&marks||styleTool.startsWith('zone'))return
 else if(marks||dragging||showMap||showTimer||geometryVisible&&tab==='focus'){dot(S.A.pos,'A','#ffbf50');if(S.dual)dot(S.B.pos,'B','#93aaff')}
}
function display(){
 if(!preview)return;
 const can=$('screen'),ctx=can.getContext('2d');
 if(showMap&&map&&!before){drawLab();return}
 if(marks&&map&&!before){
  const source=dragging?low:preview
  let w=can.width=source.width,h=can.height=source.height,im=ctx.createImageData(w,h),px=im.data,coc=optics(S,map);
  const diff=pivotDiff&&tab==='focus'&&active().pins
  const base=diff&&radiusAt({...S,dual:false,A:flatPlane(active().pins[0])},map)
  const test=diff&&radiusAt({...S,dual:false,A:active()},map)
  for(let i=0;i<w*h;i++){
   const x=(i%w+.5)/w,y=((i/w|0)+.5)/h,j=i*4,k=coc(x,y,bilinear(map,x,y));
   let sharp=isSharp(k*(S.mini?42:S.blur)),alpha=sharp?.43:.14+.5*Math.abs(k),rgb=sharp?[66,240,190]:k>0?[255,145,53]:[68,133,255];
   if(diff){
    const z=bilinear(map,x,y),was=isSharp(base(x,y,z)),now=isSharp(test(x,y,z))
    rgb=now?[64,255,190]:[255,76,125];alpha=was===now?0:.64
   }
   for(let c=0;c<3;c++)px[j+c]=source.data[j+c]*(1-alpha)+rgb[c]*alpha;
   px[j+3]=255
  }
  ctx.putImageData(im,0,0)
 }else{
  const f=before||targetAnchor>=0||!painted?preview:painted;
  can.width=f.width;can.height=f.height;ctx.putImageData(f,0,0)
 }
 $('badge').hidden=!before&&!showMap&&!marks;$('badge').textContent=before?'До':showMap?'Глубина':pivotDiff?'Изменения к параллельной':'Бирюзовый · в резкости';overlay()
}
function dimensions(limit,source=img){
 const w=source.naturalWidth,h=source.naturalHeight,k=Math.min(1,limit/Math.max(w,h),Math.sqrt((limit>4096?24000000:13000000)/(w*h)));
 return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]
}
function readPixels(limit,source=img){
 const [w,h]=dimensions(limit,source)
 const cn=document.createElement('canvas');cn.width=w;cn.height=h;
 const ctx=cn.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(source,0,0,cn.width,cn.height);const data=ctx.getImageData(0,0,cn.width,cn.height);
 cn.width=cn.height=1;return data
}
function fit(){
 if(!img)return;
 const stage=$('stage'),box=$('frame'),r=img.naturalWidth/img.naturalHeight;
 if(innerWidth<=760&&!document.body.classList.contains('big')&&innerHeight>520){
  const target=r<1?Math.min(innerHeight*.48,innerHeight-378):innerHeight*(innerHeight<650?.29:.36)
  stage.style.height=Math.min(innerWidth/r,Math.max(150,target))+'px';
 }else stage.style.removeProperty('height');
 const w=Math.min(stage.clientWidth,stage.clientHeight*r);
 box.style.width=w+'px';box.style.height=w/r+'px';
 overlay()
}
let low,fast=false;
function refresh(quick=false){
 if(mode==='bokeh'&&showMap&&pairOutput&&(pairOutput.prior!==map||pairOutput.config!==JSON.stringify(S)))mode='wipe';
 before=false;fast=quick;sync();rev++;
 clearTimeout(refresh.fine);if(quick)refresh.fine=setTimeout(()=>{if(!dragging&&!tiltDrag)refresh()},300);
 if(quick&&tab==='focus'){clearTimeout(showTimer);showTimer=setTimeout(()=>{showTimer=null;overlay()},800)}
 if(showMap||marks)display();else overlay();
 if(quick&&!S.catEye&&S.iris!=='blades'&&!S.inputBlur&&!S.haze&&!S.shadow&&!S.glow&&!S.detail&&!S.paint&&!S.reveal&&!S.mini&&!S.lights&&!marks&&!showMap&&map&&gpuPreview(low,map,S)) {drawn=rev;reportStatus('');return}
 pump()
}
async function pump(){
 if(busy||!preview||loading||rev===drawn)return;
 busy=true;const token=rev,src=fast?low:preview,base=preview;
 const w=src.width,h=src.height;
 try{
  const result=await compute({type:'render',src:src.data,w,h,map,state:S});
  if(base===preview&&token===rev){
   painted=new ImageData(result.out,w,h);
   if(!before&&!showMap&&!marks)display();
   if(!loading)reportStatus('');
  }
 }catch(err){reportStatus('');notify(err.message)}
 finally{busy=false;drawn=token;if(rev!==drawn)pump()}
}
function decodeImage(src){
 return new Promise((ok,no)=>{
  const el=new Image();el.onload=()=>ok(el);el.onerror=()=>no(Error('Браузер не смог открыть фото. Для обычного HEIC попробуй копию JPEG.'));el.src=src
 })
}
async function decodeBlob(f){
 const url=URL.createObjectURL(f);
 try{return await decodeImage(url)}finally{URL.revokeObjectURL(url)}
}
function big(){document.body.classList.toggle('big');fit()}
$('expand').onclick=$('exitview').onclick=big;
window.addEventListener('resize',fit);
if('ResizeObserver' in window)new ResizeObserver(()=>requestAnimationFrame(fit)).observe($('stage'));
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.body.classList.contains('big'))big();
 historyKey(e)
});
let nativePair=null;
function initTools(pair,match){
 nativePair=pair&&match?{pair,T:match.T}:null;
 $('calcDense').hidden=!nativePair&&!match?.sgm;
 $('calcDense').textContent=sources.sgm?'Сравнить SGM':'Рассчитать плотное стерео';
 $('sgmInfo').textContent='';$('denseOptions').hidden=!sources.sgm;
 stopAI('Кадр изменился');describeModel();$('workbench').hidden=false;$('intro').hidden=true;
 if(sources.sgm)describeSGM();if(match?.net&&sources.ai)$('aiStatus').textContent='Встроенная карта V2 Q8 · 518 px. Можно сразу заполнить пропуски стерео.'
}
function describeSGM(){
 const d=sources.sgm;if(!d)return;
 $('denseOptions').hidden=false;
 const f=x=>(x*100/(d.w*d.h)).toFixed(1)+'%';
 $('sgmInfo').textContent='SGM · опора '+f(d.count)+' · строгий отбор '+f(d.accepted)+(d.cor?' · привязка к OPPO, r = '+d.cor.toFixed(2):' · горизонтальный параллакс')+'. Штриховка показывает пропуски. '+(d.cor?'В них сохраняется OPPO.':'Для отдельной пары пропуски заполняет интерполяция.')
}
function compareSGM(){
 chosen=right='sgm';left=sources.oppo?'oppo':'photo';mode='wipe';viewMap()
}
function grayPhoto(pic){
 const v=pic.data;
 return Uint8Array.from({length:pic.width*pic.height},(_,i)=>.299*v[4*i]+.587*v[4*i+1]+.114*v[4*i+2])
}
async function runDense(other){
 if(!img||loading)return;
 if(!other&&sources.sgm){compareSGM();return}
 let now=img,start=performance.now();
 $('calcDense').disabled=$('otherBtn').disabled=true;
 $('sgmInfo').textContent='Считаю четыре направления и обратное соответствие…';
 try{
  let result;
  if(other){
   let second=await decodeBlob(other);
   if(img!==now)return;
   if(second.naturalWidth!==img.naturalWidth||second.naturalHeight!==img.naturalHeight)throw Error('Оба кадра должны быть одинакового размера.');
   const scale=Math.min(720,Math.floor(Math.sqrt(220000*Math.max(img.naturalWidth,img.naturalHeight)/Math.min(img.naturalWidth,img.naturalHeight))));
   const a=readPixels(scale),b=readPixels(scale,second);
   result=await compute({type:'rectified',a:grayPhoto(a),b:grayPhoto(b),w:a.width,h:a.height})
  }else{
   if(!nativePair)return;
   result=await compute({type:'dense',...nativePair,base:sources.oppo})
  }
  if(img!==now)return;
  dropFill();sources.sgm=result;S.agreement=false;S.strict=false;S.sgm=map?0:100;historyList=[];lab=null;updateMap();
  $('calcDense').textContent='Сравнить SGM';describeSGM();compareSGM();refresh();
  notify('Плотная карта · '+((performance.now()-start)/1000).toFixed(1)+' с')
 }catch(err){if(now===img)$('sgmInfo').textContent=err.message}
 finally{$('calcDense').disabled=$('otherBtn').disabled=false}
}
$('calcDense').onclick=()=>runDense();
$('otherBtn').onclick=()=>$('otherPhoto').click();
$('otherPhoto').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)runDense(f)};
$('strict').onclick=()=>{
 if(!sources.sgm)return;
 remember();S.strict=!S.strict;lab=null;updateMap();compareSGM();refresh()
};
$('agree').onclick=()=>applyMap('agree');
gallery.forEach((item,i)=>{
 const b=document.createElement('button'),t=document.createElement('img');t.src=item.url;t.alt='X9s Pro · '+item.time;b.append(t);b.onclick=()=>openImage(null,i);$('strip').append(b)
});
async function openImage(file,index=0){
 if(loading||exporting||!file&&!gallery.length)return;
 if(img&&sampleId>=0)sessions.set(sampleId,{state:JSON.stringify(S),sources,historyList});
 loading=true;reportStatus('Читаю снимок…');$('save').disabled=true;
 try{
  let photo,source=null,depth=null,pair=null,match=null,warning='';
  if(file){
   if(file.size>100*1024*1024)throw Error('Лимит файла — 100 МБ');
   let raw=file;
   try{
    const len=new DataView(await file.slice(-4).arrayBuffer()).getUint32(0,true);
    if(len>10&&len<=1048576&&len<file.size){
      const bytes=new Uint8Array(await file.arrayBuffer());
      const {result}=await compute({type:'inspect',bytes},[bytes.buffer]);
      if(result){raw=new Blob([result.jpg],{type:'image/jpeg'});depth=result.map;source=raw;pair=result.pair}
    }
   }catch(err){warning='Глубина недоступна. '+err.message}
   photo=await decodeBlob(raw);
  }else{
   match=gallery[index];photo=await decodeImage(match.url);
   const raw=readPixels(1400,await decodeImage(match.depth));
   depth={w:raw.width,h:raw.height,data:Uint8Array.from({length:raw.width*raw.height},(_,i)=>raw.data[4*i]),focus:match.focus};
   if(depth.w!==match.w||depth.h!==match.h)throw Error('Ошибка размеров встроенной карты')
  }
  if(depth&&Math.abs(photo.naturalWidth*depth.h/(photo.naturalHeight*depth.w)-1)>.003){
    depth=null;warning='Ориентация карты не совпала с JPEG.'
  }
  const pixels=readPixels(innerWidth<760?864:1200,photo),tiny=readPixels(510,photo);
  let src={};
  if(depth){
   if(pair){
    reportStatus('Сопоставляю стереопару…');
    try{match=await compute({type:'stereo',pair,map:depth,pic:pixels})}
    catch(e){warning='Использую OPPO. '+e.message}
   }
   src.oppo={w:depth.w,h:depth.h,data:depth.native?Uint8Array.from(depth.data,k=>Math.round(255*(1-(k/255)**depth.exp))):depth.data};
   if(match)src.stereo=refine(src.oppo,match,pixels);
   if(!file&&match?.sgm){
    const decodePlane=async url=>{const raw=readPixels(1400,await decodeImage(url));return Uint8Array.from({length:raw.width*raw.height},(_,i)=>raw.data[i*4])};
    if(match.net){src.ai={w:match.w,h:match.h,data:await decodePlane(match.net)}}
    src.sgm={...match.stats,data:await decodePlane(match.sgm),conf:await decodePlane(match.conf)}
   }
  }
  clearPointers();scanFixture=benchmark=null;originalJPEG=source;$('sourceBox').hidden=!source;img=photo;preview=pixels;low=tiny;painted=null;sources=src;
  demoScene='';listenGuide();sampleId=file?-1:index;
  $$('#strip button').forEach((b,i)=>b.setAttribute('aria-pressed',i===sampleId));
  fileName=file?file.name:'X9s Pro · '+match.time.replace(/(..)(..)(..)/,'$1:$2:$3')+' · превью';
  $('workbench').classList.toggle('vertical',photo.naturalHeight>photo.naturalWidth)
  $('name').textContent=fileName;$('size').textContent=photo.naturalWidth+' × '+photo.naturalHeight;
  initial=depth?.focus||[.5,.5];const resume=sessions.get(sampleId);
  if(resume)sources=resume.sources;
  S=resume?JSON.parse(resume.state):defaults(initial);
  if(!resume&&sources.oppo){S.stereo=0;if(sources.ai)S.ai=0}initTools(pair,match);initLab();updateMap();historyList=resume?.historyList||[];marks=false;showMap=before=three=pinning=false;
  $('stackNote').textContent='';$('manualBox').open=false;
  autoPending=null;cityPlan=null
  $('zonePanel').open=$('pivotPanel').open=$('guides').open=false
  rooms.depth=map?'cards':'ai'
  selectTab(workspace==='auto'?'focus':'depth');if(workspace==='auto')focusView(false)
  fit();setWindow(1);ready=true;
  if(warning)notify(warning);
  reportStatus('Проявляю…')
 }catch(e){notify(e.message);reportStatus('')}
 finally{loading=false;$('save').disabled=!ready;refresh()}
}
$('needDepth').onclick=()=>selectTab('depth');
$('open').onclick=()=>$('photo').click();
$('photo').onchange=e=>{if(e.target.files[0])openImage(e.target.files[0]);e.target.value=''};
$('about').onclick=()=>$('help').showModal();
$('demo').onclick=()=>{$('help').close();if(gallery.length)openImage(null);else $('photo').click()};
$('compare').onclick=()=>{before=!before;sync();display()};
$('finish').onclick=()=>$('resultView').click();
$('grid').onclick=()=>{geometryVisible=false;marks=pivotDiff||!marks||before;pivotDiff=false;showMap=before=false;sync();display()};
$('showMap').onclick=()=>{geometryVisible=false;if(showMap&&!before)focusView(false);else {mode='solo';chosen='final';viewMap()}};
$('planeA').onclick=()=>{resetTools();S.active='A';three=false;sync();overlay()};
$('planeB').onclick=()=>{resetTools();remember();S.active='B';
 if(!S.dual&&sampleId===0&&S.B.pos[0]===.3)S.B.pos=[.83,.5];
 S.dual=true;three=false;refresh(true);refresh();notify('Коснись второго объекта на фото')};
$('dropB').onclick=()=>{resetTools();remember();S.active='A';S.dual=false;three=false;refresh()};
$('flat').onclick=()=>{resetTools();remember();S[S.active]=flatPlane(active().pos);three=false;refresh()};
$('iris').onchange=e=>{remember();S.iris=e.target.value;refresh()};
$('factory').onclick=()=>applyMap('oppo');
$('blend').onclick=()=>applyMap('mean');
$('invert').onclick=()=>{remember();S.reverse=!S.reverse;updateMap();refresh()};
$('pin').onclick=()=>{pinning=!pinning;before=false;sync();display()};
$('clearPins').onclick=()=>{remember();S.pins=[];manualMap();updateMap();if(!map)showMap=marks=false;mode='solo';chosen=right='final';lab=null;refresh();display()};
function manualMap(){
 if(!S.pins.length){delete sources.manual;return}
 const pic=readPixels(320),w=pic.width,h=pic.height;
 const data=new Uint8Array(w*h),idx=(x,y)=>4*(Math.min(h-1,y*h|0)*w+Math.min(w-1,x*w|0)),v=pic.data;
 const points=S.pins.map(([x,y,z])=>[x,y,z,idx(x,y)]);
 for(let i=0;i<data.length;i++){
  let x=(i%w+.5)/w,y=((i/w|0)+.5)/h,k=4*i,num=0,total=0;
  for(let [a,b,z,j] of points){
   let cd=((v[k]-v[j])**2+(v[k+1]-v[j+1])**2+(v[k+2]-v[j+2])**2)/14000;
   let q=1/((.00005+(a-x)**2+(b-y)**2)*(1+cd));total+=q;num+=z*q
  }
  data[i]=Math.round(num/total*2.55)
 }
 sources.manual={w,h,data}
}
let mode='wipe',left='photo',right='final',chosen='final',pickPos=null,divider=.45,moving=false,monochrome=false;
let styleTool='single',selection=null,choice=null,rectStart=null,rectEnd=null;
let lab=null,labKey='',labMap=null,labImage=null;
const titles={photo:'Фото',final:'Итог',oppo:'OPPO',stereo:'Точки',filled:'Гибрид ИИ',sgm:'SGM',agree:'Согласие',safe:'Коррекция',mean:'Среднее',external:'Своя',ai:'V2 Q8',ai3:'V3',aif:'V2 FP32',stack:'Серия',manual:'Опоры'};
const fmt=v=>(v*100).toFixed(1)+'%';
let effectJob=0,pairOutput=null;
function forRender(id){
 const m=mapAt(id);if(!m?.conf)return m;
 if(id==='sgm'&&!sources.oppo)return {w:m.w,h:m.h,data:m.data};
 const baseline=sources.oppo||map;
 return {w:m.w,h:m.h,data:m.data.map((v,i)=>m.conf[i]>=26?v:baseline.data[i])}
}
async function pairPreview(){
 if(!map)return;
 if(left==='photo'||left===right){
  left=sources.oppo?'oppo':'final';
  if(right===left||right==='final'&&sources.oppo&&S.stereo===0)right=sources.stereo?'safe':lab.ids.find(k=>k!==left)||'final'
 }
 chosen=right;const image=preview,token=++effectJob,prior=map,config=JSON.stringify(S),keys=left+'/'+right;
 mode='bokeh';showMap=true;before=marks=false;pairOutput=null;sync();drawLab();
 const w=image.width,h=image.height; $('pairStatus').textContent='Считаю оба варианта…';
 try{
  const calc=async id=>{
   if(id==='photo')return image.data;
   const {w:mw,h:mh,data}=forRender(id);
   return (await compute({type:'render',src:image.data,w,h,map:{w:mw,h:mh,data},state:S})).out
  };
  const first=await calc(left);if(token!==effectJob)return;
  const second=await calc(right);
  if(token===effectJob&&mode==='bokeh'&&prior===map&&keys===left+'/'+right&&config===JSON.stringify(S)&&image===preview){
   pairOutput={first,second,prior,config,keys};if(showMap&&!before)drawLab()
  }
 }catch(e){if(token===effectJob){notify(e.message);mode='wipe';viewMap()}}
 finally{if(token===effectJob)$('pairStatus').textContent=''}
}
$('effects').onclick=()=>pairPreview();
function initLab(){
 loadAnchors();$('measureBox').open=false;
 effectJob++;pairOutput=null;$('pairStatus').textContent='';
 mode='wipe';left='photo';right=chosen='final';pickPos=null;divider=.45;lab=null;moving=false;
 resetTools();$('split').value=45;
}
function resetTools(){
 pivotPicking=-1;pivotDiff=pivotEditing=false
 styleTool='single';selection=choice=rectStart=rectEnd=null;three=false;picking=[];$('variants').hidden=true
}
function mapAt(k){return k==='final'?map:lab?.maps[k]}
function refreshLab(){
 if(!map||!preview)return;
 let key=Object.keys(sources).join(',')+S.reverse+S.strict;
 if(!lab||labKey!==key||labImage!==img||lab.originals.some(([k,v])=>v!==sources[k])){
  labKey=key;labImage=img;
  const base=sources.oppo||sources.sgm||sources.external||sources.ai||sources.ai3||sources.aif||sources.stack||sources.manual;
  const maps={};
  for(let k of Object.keys(mixNames)){
   const m=sources[k];if(!m)continue;
   const inv=k==='external'&&S.reverse;
   maps[k]=k==='filled'||k==='stereo'||(k==='sgm'&&sources.oppo&&m.cor)||(m===base&&!inv)?m:alignTo(m,base,inv)
  }
  if(maps.sgm&&S.strict){
   const m=maps.sgm;
   maps.sgm={...m,data:m.data.map((v,i)=>m.conf[i]>=128?v:(m.strictData?.[i]??base.data[i])),conf:m.conf.map(v=>v>=128?v:0)}
  }
  if(sources.stereo){
   const both={oppo:sources.oppo,stereo:sources.stereo};
   maps.safe=fuse(both,{oppo:80,stereo:65,guard:true});
   if(sources.sgm?.cor)maps.agree=fuse({...both,sgm:sources.sgm},{oppo:80,stereo:65,guard:true,agreement:true});
   maps.mean=fuse(both,{oppo:80,stereo:65,guard:false})
  }
  let ids=['final',...Object.keys(maps)];
  let bins=new Uint32Array(256);
  for(let v of base.data)bins[v]++;
  let low=0,high=255,l=0,h=0;
  while(low<255&&(l+=bins[low])<base.data.length*.01)low++;
  while(high>0&&(h+=bins[high])<base.data.length*.01)high--;
  if(high-low<16){low=0;high=255}
  lab={maps,ids,low,high,originals:Object.entries(sources),buttons:{},thumbs:{}};
  if(!ids.includes(chosen))chosen='final';
  if(!ids.includes(right))right=chosen;
  if(!ids.includes(left))left='photo';if(mode==='conf'&&!sources.stereo&&!sources.sgm&&!sources.stack)mode='solo';
  $('cards').replaceChildren();
  for(let id of ids){
   const b=document.createElement('button'),thumb=document.createElement('canvas'),name=document.createElement('span'),sub=document.createElement('small');
   name.textContent=titles[id];thumb.width=132;thumb.height=90;b.append(thumb,name,sub);$('cards').append(b);
   lab.buttons[id]=b;lab.thumbs[id]={thumb,sub};
   b.onclick=()=>{chosen=right=id;mode='solo';viewMap()}
  }
  for(let id of ['lhs','rhs','pickDepth']){
   $(id).replaceChildren();
   for(let k of (id==='lhs'?['photo',...ids]:ids)){
    const el=document.createElement('option');el.value=k;el.textContent=id==='pickDepth'&&k==='final'?'Итог · текущая карта':titles[k];$(id).append(el)
   }
  }
  labMap=null
 }
 if(labMap!==map||lab.color!==monochrome){
  labMap=map;lab.color=monochrome;
  for(let k of lab.ids){
   const {thumb,sub}=lab.thumbs[k],m=mapAt(k);
   let w=thumb.width=Math.min(360,Math.max(26,Math.round(100*m.w/m.h))),h=thumb.height=100,ctx=thumb.getContext('2d'),d=ctx.createImageData(w,h),n=0,valid=0,err=0;
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i+.5)/w,y=(j+.5)/h,p=(Math.floor(y*m.h)*m.w+Math.floor(x*m.w)),v=m.data[p];
    paintDepth(d.data,4*(j*w+i),v,m.conf?.[p],i,j);
    n++;if(!m.conf||m.conf[p]>=26){valid++;err+=Math.abs(v-map.data[p])}
   }
   ctx.putImageData(d,0,0);
   sub.textContent=k==='final'?'для фокуса':m.conf?'опора '+Math.round(100*valid/n)+'%':k==='safe'?'по участкам':k==='mean'?'по весам':'Δ '+(err/Math.max(1,valid)/2.55).toFixed(1)+' п.п.'
  }
 }
}
const lut=[[26,38,78],[52,117,185],[55,190,174],[241,215,111],[255,133,94]];
function paintDepth(a,j,z,q,x,y){
 if(q!==undefined&&q<26){const g=(((x>>3)+(y>>3))%2)?42:29;a[j]=g;a[j+1]=g+1;a[j+2]=g+4}
 else {
  let t=clamp01((z-lab.low)/(lab.high-lab.low))*4;
  if(monochrome){a[j]=a[j+1]=a[j+2]=t*63.75}
  else{let k=Math.min(3,t|0),f=t-k;for(let c=0;c<3;c++)a[j+c]=lut[k][c]*(1-f)+lut[k+1][c]*f}
 }
 a[j+3]=255
}
function panelState(){
 repairPanel();
 $('agree').hidden=!sources.sgm?.cor;press('strict',S.strict);
 $('stereoImport').hidden=!!sources.oppo;
 if(S.agreement&&S.guard&&S.oppo&&S.stereo&&sources.sgm?.cor)$('depthLabel').textContent='Согласие · OPPO + два стереометода';
 $('mapBar').hidden=!map; $('lab').hidden=!map;$('expertMix').hidden=!map;
 $('variants').hidden=!choice;
 for(let id of ['single','two','three','region'])press(id,styleTool===id);
 for(let id of ['single','two','three','region','smartFocus','autoLens'])$(id).disabled=!map;
 $('legend').hidden=before||!map||(!showMap&&!marks);
 if(marks){$('leftKey').textContent='Дальний';$('rightKey').textContent='Ближний';$('legend').className='mask'}
 if(!map){$('depthInfo').textContent='В файле нет доступной глубины. Можно запустить нейросеть, загрузить карту, собрать серию или расставить опоры.';return}
 if(tab==='focus'){
  $('probe').textContent=three?'Отметь точку '+(picking.length+1)+' из '+(styleTool==='two'?2:3)+' на фото.':styleTool==='region'?'Протяни рамку вокруг объекта. Сравним варианты плоскости.':'Тап по фото задаёт фокус. Близость '+fmt(median(map,...active().pos)+active().shift/100)+' · '+S.active;
 }
 if(tab==='focus'&&S.mini&&S.anchors&&!three&&styleTool==='single'){
  const r=sceneRange(S,map);
  $('probe').textContent=r.error?'Проверь калибровку в оптике':S.active+' · сцена '+distanceText(r,median(map,...active().pos)+active().shift/100)
 }
 if(tab!=='depth'&&!showMap)return;
 refreshLab();
 for(let k of lab.ids)lab.buttons[k].setAttribute('aria-pressed',k===chosen);
 for(let k of ['solo','wipe','delta','conf'])press(k,mode===k&&showMap);
 $('cross').hidden=mode!=='wipe'&&mode!=='delta'&&mode!=='bokeh';$('split').hidden=mode!=='wipe'&&mode!=='bokeh';
 $('pickDepth').value=chosen;
 $('mapTip').textContent=chosen==='final'?'Коснись объекта в режиме фокуса, чтобы оставить его резким.':'Это просмотр. Для замены нажми «Применить карту».';
 $('lhs').value=left;$('rhs').value=right;
 $('conf').disabled=!sources.stereo&&!sources.sgm&&!sources.stack;
 $('delta').disabled=lab.ids.length<=2;
 $('palette').textContent=monochrome?'Ч/б ▾':'Цвет ▾';
 $('split').style.setProperty('--pct',divider*100+'%');
 document.querySelector('[data-next="focus"]').textContent=chosen==='final'?'К фокусу →':'Применить «'+titles[chosen]+'» →';
 $('adopt').disabled=chosen==='final'||chosen==='photo';$('adopt').textContent=chosen==='final'?'Карта применена':'Применить карту';
 $('autoMix').disabled=lab.ids.length<3;
 const st=sources.stereo;
 $('depthInfo').textContent=st?'Стерео · '+st.count+' взаимных совпадений. Для коррекции осталось '+st.eligible+'. Покрытие стерео '+st.coverage+'%. Коррекция меняет '+fmt(st.changed/(st.w*st.h))+' пикселей.':map?'Коснись снимка, чтобы сравнить оценки глубины.':'Глубины в файле нет. Добавь нейросеть, готовую карту или опоры.';
 press('effects',mode==='bokeh');$('effects').disabled=lab.ids.length<3;
 $('diag').textContent=mode==='bokeh'?'Два рендера с одной оптикой и одним фокусным якорем. В пробелах стерео используется OPPO. Для лупы сначала укажи точку на фото.':mode==='conf'?'Светлое — больше опоры для коррекции. Чёрное — поправка не предлагается. Это не вероятность.':mode==='delta'?'Красное — расхождение от 8 п.п. и выше. Штриховка — нет опоры. Расхождение не показывает, кто прав.':mode==='wipe'?'Сдвигай разделитель на фото. Коснись детали для сравнения чисел. Δ — отклонение от итога.':chosen==='agree'?'Локальная поправка допустима, если оба метода подтверждают её направление. Пропуски и контуры сохраняют OPPO.':chosen==='sgm'?'Плотное стерео. Штриховка обозначает исключённые области. Порог можно изменить под картами.':chosen==='safe'?'OPPO с локальными поправками по согласованному стерео. На резких границах сохраняется OPPO.':chosen==='stereo'?'Стерео приведено к шкале OPPO. Штриховка — недостаточно данных. В результате здесь останется OPPO.':chosen==='mean'?'OPPO и стерео в пропорции 80 к 65 с учётом опоры.':'Цветовая шкала общая для всех карт. Δ — среднее отличие от итога по сетке, не оценка точности.';
 if(mode==='conf'&&chosen==='filled')$('diag').textContent='Белое — локальная поправка ИИ. Серое — общая привязка. Чёрное — исходная карта.';
 if(mode==='bokeh'&&!sources.oppo)$('diag').textContent='Слева и справа одинаковая оптика. На карте SGM пробелы заполнены по ближайшим пикселям с учётом яркости.';
 if(showMap){
  if(mode==='laser')$('diag').textContent='Видны только проекции LiDAR в пропусках стерео с ошибкой свыше 3 px хотя бы в одном варианте.';
  if(mode==='bokeh'||mode==='laser')$('legend').hidden=true;
  $('leftKey').textContent=mode==='delta'?'Совпадение':mode==='conf'&&chosen==='filled'?'Исходная':mode==='conf'?'Нет опоры':'Дальше';
  $('rightKey').textContent=mode==='delta'?'8+ п.п.':mode==='conf'&&chosen==='filled'?'Локальный ИИ':mode==='conf'?'Сильная опора':'Ближе';
  $('legend').className=mode==='delta'?'diff':monochrome||mode==='conf'?'gray':''
 }
 readPoint()
}
function readPoint(){
 $('reading').textContent=pickPos&&lab?lab.ids.map(k=>{
  let m=mapAt(k),i=Math.min(m.w-1,Math.floor(pickPos[0]*m.w))+Math.min(m.h-1,Math.floor(pickPos[1]*m.h))*m.w;
  return titles[k]+' '+(m.conf&&m.conf[i]<26?'—':fmt(m.data[i]/255))
 }).join(' · '):''
}
function drawLab(){
 refreshLab();
 const cn=$('screen'),ctx=cn.getContext('2d'),w=cn.width=preview.width,h=cn.height=preview.height,im=ctx.createImageData(w,h),out=im.data;
 if(mode==='laser'&&benchmark)return drawLaser(ctx,im,w,h);
 if(mode==='bokeh'&&pairOutput&&pairOutput.prior===map&&pairOutput.config===JSON.stringify(S)&&pairOutput.keys===left+'/'+right){
  const cut=Math.round(divider*w)*4;
  for(let y=0;y<h;y++){
   let j=4*y*w;out.set(pairOutput.first.subarray(j,j+cut),j);out.set(pairOutput.second.subarray(j+cut,j+4*w),j+cut)
  }
  ctx.putImageData(im,0,0);$('badge').hidden=false;$('badge').textContent=titles[left]+' / '+titles[right]+' · боке';overlay();return
 }
 const a=mapAt(left),b=mapAt(right)||map,m=mapAt(chosen)||map,cf=confidence();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=Math.floor((y+.5)*map.h/h)*map.w+Math.floor((x+.5)*map.w/w),j=4*(y*w+x);
  if((mode==='wipe'||mode==='bokeh')&&x<divider*w&&!a){out[j]=preview.data[j];out[j+1]=preview.data[j+1];out[j+2]=preview.data[j+2];out[j+3]=255}
  else if(mode==='delta'&&a){
   const q=left==='sgm'&&right==='filled'&&!sources.oppo?255:Math.min(a.conf?.[i]??255,b.conf?.[i]??255);
   if(q<26)paintDepth(out,j,0,q,x,y);
   else {const v=Math.min(1,Math.abs(a.data[i]-b.data[i])/20.4);out[j]=18+237*v;out[j+1]=23+60*v;out[j+2]=37+36*v;out[j+3]=255}
  }else if(mode==='conf'&&cf){out[j]=out[j+1]=out[j+2]=cf[i];out[j+3]=255}
  else{const target=mode==='wipe'?(x<divider*w?a:b):m;
   paintDepth(out,j,target.data[i],target.conf?.[i],x,y)}
 }
 ctx.putImageData(im,0,0);
 $('badge').hidden=false;$('badge').textContent=mode==='wipe'?titles[left]+'  /  '+titles[right]:mode==='delta'?'Δ  '+titles[left]+'  /  '+titles[right]:mode==='conf'&&chosen==='filled'?'Заполнение ИИ':mode==='conf'?'Опора коррекции':titles[chosen];overlay()
}
function viewMap(){
 if(!map)return;showMap=true;before=marks=false;sync();display()
}
function compareMode(id){
 mode=id;
 if(id==='delta'&&(left==='photo'||left===right)){
  if(right==='final'&&sources.stereo&&S.oppo&&!S.stereo)right='safe';
  left=lab.ids.find(k=>k!==right&&k!=='final')||'final'
 }
 if(id==='wipe'&&left===right)left='photo';
 viewMap()
}
for(let k of ['solo','wipe','delta','conf'])$(k).onclick=()=>compareMode(k);
$('palette').onclick=()=>{monochrome=!monochrome;viewMap()};
$('lhs').onchange=e=>{left=e.target.value;if(mode==='bokeh'&&left!=='photo'){pairPreview();return}if(left==='photo')mode='wipe';viewMap()};
$('rhs').onchange=e=>{right=chosen=e.target.value;if(mode==='bokeh'){pairPreview();return}viewMap()};
function setDivider(f){
 divider=Math.max(0,Math.min(1,f));$('split').value=divider*100;$('split').style.setProperty('--pct',divider*100+'%');drawLab()
}
$('split').oninput=e=>{if(!showMap)viewMap();setDivider(+e.target.value/100)};
function applyMap(key){
 if(!map)return;
 remember();resetTools();
 for(const k of Object.keys(mixNames))S[k]=0;
 S.agreement=key==='agree'||(key==='auto'&&!!sources.sgm?.cor);S.guard=key==='safe'||key==='auto'||S.agreement;
 if(key==='safe'||key==='mean'||key==='agree'){S.oppo=80;S.stereo=65}
 else if(key==='auto'){for(let k of Object.keys(mixNames))if(sources[k])S[k]=k==='sgm'&&!sources.sgm?.cor?55:defaults()[k]}
 else S[key]=100;
 updateMap();right=chosen='final';mode='solo';showMap=true;marks=false;refresh();notify('Карта для фокуса обновлена')
}
$('pickDepth').onchange=e=>{left='photo';chosen=right=e.target.value;mode='wipe';divider=.5;$('split').value=50;viewMap()};
$('adopt').onclick=()=>applyMap(chosen);
$('autoMix').onclick=()=>applyMap('auto');
$('guard').onclick=()=>{remember();S.guard=!S.guard;updateMap();chosen=right='final';mode='solo';showMap=true;marks=false;refresh()};
function focusView(mask){
 if(!mask)pivotPicking=-1;marks=mask;before=showMap=false;sync();display()
}
function bindSuggest(box,pt){
 if(!map)return;
 choice=propose(map,box,pt,S);selection=box;
 let report=o=>'внутри '+fmt(o.inside)+', снаружи '+fmt(o.outside);
 $('stats').textContent='Без наклона · '+report(choice.flat)+'\nС наклоном · '+report(choice.tilt)+'\nРезкость по текущей оптике, оценка по сетке. '+(choice.tilt.invalid?'Наклон выходит за пределы модели. ':'')+(choice.ratio<.18?'Область неоднородна. Проверь границу.':'');
 applyPlane(choice.best,true)
}
function applyPlane(v,auto=false){
 if(!choice)return;
 remember();S[S.active]={...v.p};styleTool='single';three=false;
 press('tryFlat',v===choice.flat);press('tryTilt',v===choice.tilt);
 $('variants').hidden=false;
 if(auto)notify(v===choice.flat?'Без наклона · преимущество наклона мало':'Выбран наклон по области');
 marks=true;showMap=false;refresh()
}
$('tryFlat').onclick=()=>applyPlane(choice.flat);
$('tryTilt').onclick=()=>applyPlane(choice.tilt);
$('smartFocus').onclick=()=>{
 const [x,y]=active().pos;
 bindSuggest([Math.max(0,x-.12),Math.max(0,y-.12),Math.min(1,x+.12),Math.min(1,y+.12)],[x,y])
};
$('autoLens').onclick=()=>{remember();Object.assign(S,chooseOptics(map,S));marks=showMap=false;refresh();notify('Переход подобран по разбросу глубины')};
$('angleView').oninput=e=>{$('viewLabel').textContent=e.target.value+'°';e.target.style.setProperty('--pct',e.target.value/90*100+'%');plot()};
$('volume').ontoggle=plot;
for(let k of ['single','two','three','region'])$(k).onclick=()=>{
 hand=false;$('pivotPanel').open=$('zonePanel').open=false;resetTools();styleTool=k;three=k==='two'||k==='three';focusView(false)
};
$$('[data-next]').forEach(b=>b.onclick=()=>{
 if(b.dataset.next==='focus'&&chosen!=='final'&&chosen!=='photo')applyMap(chosen);
 selectTab(b.dataset.next)
});
$('last').onclick=()=>$('save').click();
function commitPhotoPoint(pt){
 if(before)return
 if(workspace==='auto'){
  if(!map||showMap||cityJob)return
  scanCity(true,pt);return
 }
 if(tab==='lens'&&$('inspectBlur').open&&map){scanPoint=pt;marks=before=showMap=false;sync();display();return}
 if(targetAnchor>=0&&tab==='lens'&&S.mini&&$('measureBox').open&&map){placeAnchor(pt);return}
 if(pinning){if(S.pins.length>=80){notify('До 80 опор на кадр');return}remember();S.pins.push([...pt,S.pinZ]);S.manual=75;manualMap();updateMap();showMap=true;chosen=right='final';mode='solo';marks=false;refresh();return}
 if(!map){selectTab('depth');notify('Сначала добавь карту или опоры глубины');return}
 if(showMap&&!before){
  pickPos=pt;readPoint();overlay();return
 }
 if(tab!=='focus'||workspace==='lab'&&rooms.focus!=='place')return
 if(styleTool==='single'&&pivotPicking<0&&($('zonePanel').open||$('pivotPanel').open&&active().pins&&!hand)){
  notify(intentText());return
 }
 if(tab==='focus'&&pivotPicking>=0&&active().pins){pivotPlace(pt);return}
 if(three){
  picking.push(pt);
  if(picking.length===(styleTool==='two'?2:3)){
   try{const pins=picking.slice(),fitted=styleTool==='two'?throughTwo(pins,map):solve(pins,map);
    remember();S[S.active]={...fitted,pins,rule:pins.length===3?'three':'turn'};resetTools();$('pivotPanel').open=true;marks=true;showMap=false;refresh();notify('Плоскость '+S.active+' построена')}
   catch(e){picking.pop();notify(e.message)}
  }
  sync();overlay();return
 }
 resetTools();remember();active().pos=pt;active().shift=0;delete active().pins;delete active().rule;delete active().goal;S.lesson=null;refresh()
}
function addSource(key,m){
 sources[key]=m;S[key]=defaults()[key];historyList=[];updateMap();three=pinning=false;
 chosen=right='final';mode='wipe';left=sources.oppo?'oppo':'photo';showMap=true;marks=false;refresh();notify(mixNames[key]+' · добавлено')
}
$('stackOpen').onclick=()=>$('stackFiles').click();
$('stackFiles').onchange=async e=>{
 const files=[...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
 e.target.value='';const current=img;
 if(files.length<2||files.length>8)return notify('Выбери от 2 до 8 кадров');
 $('stackOpen').disabled=true;$('stackNote').textContent='Оцениваю локальную резкость…';
 try{
  const pic=readPixels(640),frames=[];
  for(let f of files)frames.push(readPixels(640,await decodeBlob(f)));
  const m=await compute({type:'stack',frames,pic});
  if(img===current){addSource('stack',m);$('stackNote').textContent='Совмещено кадров · '+files.length}
 }catch(e){$('stackNote').textContent=e.message}finally{$('stackOpen').disabled=false}
};
const modelFiles=@@MANIFEST@@,localWeights={},standalone=@@LOCAL@@,embedded=!!$('weights64')
const modelCache='@@MODEL_CACHE@@'
let currentAI=null,shelfGeneration=0
async function checkModels(){
 const serial=++shelfGeneration,id=$('modelChoice').value||'v2'
 $('modelShelf').hidden=standalone
 if(standalone)return
 try{
  const cache=await caches.open(modelCache)
  const urls=new Set((await cache.keys()).map(req=>req.url))
  if(serial!==shelfGeneration)return
  const missing=['runtime.bin',...required(id)].filter(file=>!urls.has(new URL('ai/'+file,location.href).href))
  const mb=missing.reduce((s,file)=>s+modelFiles[file][0],0)/1e6
  $('modelLocal').textContent=missing.length?'Для работы без сети осталось '+mb.toFixed(1)+' МБ.':'Файлы модели в кэше браузера · можно считать без сети.'
  $('saveModel').hidden=!missing.length
 }catch{
  if(serial!==shelfGeneration)return
  $('modelLocal').textContent='Кэш браузера недоступен. Нужна сеть или файлы модели.'
  $('saveModel').hidden=true
 }
}
const required=id=>id==='v3'?['v3.bin','v3-weights.bin']:[id==='v4'?'v2-fp.bin':'v2-q.bin']
function showNetShape(){
 if(!img)return ''
 const shape=netShape(...dimensions(1120),+$('netSize').value).join(' × ')
 const label='Вход ИИ '+shape+' · фото '+img.naturalWidth+' × '+img.naturalHeight
 $('netShape').textContent=label
 return label
}
$('netSize').onchange=showNetShape
function describeModel(){
 showNetShape()
 checkModels();
 const id=$('modelChoice').value||'v2',parts=required(id),ready=parts.every(n=>localWeights[n])&&(embedded||localWeights['runtime.bin']||!standalone)||embedded&&id==='v2'
 if(standalone&&!embedded&&!localWeights['runtime.bin'])parts.unshift('runtime.bin');
 const mb=(parts.reduce((s,n)=>s+modelFiles[n][0],0)/1e6).toFixed(1)
 $('fileNote').textContent='Для ручной загрузки выбери из папки ai одновременно '+parts.join(' и ')+'.'
 $('aiStatus').textContent=ready?'Файлы на устройстве · '+mb+' МБ':standalone?'Выбери '+parts.join(' и ')+' из папки ai в архиве сборки.':'Веса · '+mb+' МБ. Обработка на устройстве.'
 $('chooseV3').textContent='Выбрать файлы модели'
}
$('modelChoice').onchange=describeModel
$('chooseV3').onclick=()=>$('bundleV3').click()
$('bundleV3').onchange=e=>{
 for(let f of e.target.files)if(Object.hasOwn(modelFiles,f.name))localWeights[f.name]=f
 e.target.value='';describeModel()
}
function stopAI(t){
 const job=currentAI;if(!job)return
 clearTimeout(job.timer);job.worker.terminate();URL.revokeObjectURL(job.url);currentAI=null
 for(let k of ['modelChoice','aiRun','netSize','diagnose','chooseV3','saveModel'])$(k).disabled=false
 $('aiCancel').hidden=true;$('aiStatus').textContent=t;checkModels()
}
$('saveModel').onclick=()=>startAI(false,true)
function startAI(test=false,saveOnly=false){
 if(!img||currentAI)return
 const id=$('modelChoice').value||'v2',limit=+($('netSize').value||518),pic=saveOnly?null:readPixels(1120),photo=img
 const key=id==='v2'?'ai':id==='v3'?'ai3':'aif'
 const txt=$('aiStatus'),start=performance.now()
 if(standalone&&!(embedded&&id==='v2')&&(!embedded&&!localWeights['runtime.bin']||required(id).some(n=>!localWeights[n]))){
  $('models').querySelector('details').open=true;describeModel();$('chooseV3').click();return
 }
 let url=URL.createObjectURL(new Blob([$('brainCode').textContent],{type:'text/javascript'}))
 try{
  const worker=new Worker(url,{type:'module'})
  const job=currentAI={worker,url,timer:setTimeout(()=>stopAI('Превышены 3 минуты. Попробуй 518 px и V2 Q8.'),180000)}
  for(let k of ['modelChoice','aiRun','netSize','diagnose','chooseV3','saveModel'])$(k).disabled=true
  $('aiCancel').hidden=false;txt.textContent='Подготовка модели…'
  worker.onerror=e=>{if(currentAI===job)stopAI('Не запустился обработчик · '+(e.message||'открой в Chrome вместо встроенного просмотра'))}
  worker.onmessage=({data:d})=>{
   if(currentAI!==job)return
   if(d.phase){txt.textContent=d.phase;clearTimeout(job.timer);job.timer=setTimeout(()=>stopAI('Нет ответа 3 минуты. Проверь сеть или выбери меньший размер.'),180000);return}
   if(d.saved){stopAI('Модель проверена и сохранена в этом браузере.');return}
   if(d.error){stopAI(d.error+' · карты сохранены');return}
   const v=d.out
   if(img!==photo){stopAI('Снимок изменился');return}
   const elapsed=(performance.now()-start)/1000
   stopAI((test?'Проверка пройдена':'Готово')+' · '+mixNames[key]+' · '+v.W+' × '+v.H+' · '+(v.ms/1000).toFixed(2)+' с на расчёт · '+elapsed.toFixed(2)+' с всего · выход '+v.lo.toFixed(2)+'…'+v.hi.toFixed(2))
   if(test)return
   const prior=!!map,oldKey=sources.oppo?'oppo':['ai','ai3','aif'].find(k=>k!==key&&sources[k])||'final'
   dropFill(key);sources[key]=v;if(prior&&!S[key+'_seen'])S[key]=0
   if(!prior)S[key]=100
   S[key+'_seen']=true;historyList=[];lab=null;updateMap();resetTools()
   left=prior?oldKey:'photo';chosen=right=key;mode='wipe';marks=false;showMap=true;refresh()
   if(workspace==='lab'&&tab==='depth'){rooms.depth='cards';workflowUI()}
   afterAutoAI()
   if(workspace!=='auto')notify(prior?'Карта готова к просмотру. Для замены нажми «Применить карту».':'Карта готова. Перейди к фокусу.')
  }
  const packed={}
  if(embedded){packed['runtime.bin']=$('wasm64').textContent;if(id==='v2')packed['v2-q.bin']=$('weights64').textContent}
  worker.postMessage({pic,id,saveOnly,cache:modelCache,limit,local:saveOnly?{}:localWeights,packed,base:standalone?'':new URL('./',location.href).href,files:modelFiles,runtime:$('ort64').textContent,module:$('module64').textContent},pic?[pic.data.buffer]:[])
 }catch(e){if(currentAI)stopAI(e.message);else{URL.revokeObjectURL(url);txt.textContent=e.message}}
}
$('aiCancel').onclick=()=>stopAI('Расчёт остановлен')
$('aiRun').onclick=()=>startAI()
$('diagnose').onclick=()=>startAI(true)
describeModel()
function miniUpdate(){
 const enabled=S.mini;measureUI()
 $('inspectBlur').hidden=!map
 for(let k of ['classic','mini','quickMini','miniAuto','miniFlat'])$(k).disabled=!map
 press('classic',!enabled);press('mini',enabled)
 $('miniInfo').hidden=!enabled;$('quickMini').hidden=!map
 for(let k of ['autoLens','presets','wrapblur','wrapnear','wrapfar','wrapfade','wrapcurve','legacyInfo'])$(k).hidden=enabled
 if(!enabled||!map)return
 const p=miniOptics(S,map),stats=miniStats(S,map),lens=p[S.active],[x,y]=active().pos
 const z=median(map,x,y)+active().shift/100
 const R=t=>Math.round(t*100)+'%'
 const tilt=S.A.sx||S.A.sy||(S.dual&&(S.B.sx||S.B.sy))
 const cm=v=>v>0?(1/v/10).toFixed(1).replace('.',',')+' см':v<0?'вне сцены':'∞'
 $('lensRead').textContent='Масштаб 1∶'+stats.K+'  ·  Фокус '+S.active+' ≈ '+cm(lens.at)
 $('dof').textContent=(lens.closest>0?'Резкость на макете у '+S.active+' ≈ '+cm(lens.closest)+' – '+cm(Math.max(0,lens.farthest)):'Область резкости за пределами сцены')+' · r < 0,6 px / 1000'+(lens.angle?' · наклон ≈ '+lens.angle.toFixed(2).replace('.',',')+'°':'')
 const warning=p.A.approx||p.B?.approx?'Такой наклон или сдвиг недостижим для этой линзы. Применено приближение. ':tilt?'При наклоне форма пятна приближена. ':''
 $('miniNote').textContent=(S.scale!==p.K?'Масштаб ограничен для этой оптики. ':'')+warning+(S.dual?'A + B имитируют склейку двух фокусировок. ':'')+'По сетке в резкости '+R(stats.sharp)+' · ближе '+R(stats.near)+' · дальше '+R(stats.far)+'. '+(stats.clip>.005?'На '+R(stats.clip)+' кадра достигнут предел 42 px / 1000. ':'')+(stats.p85<1?'Слабое разделение планов. Увеличь масштаб или открой диафрагму.':'')
 const curve=t=>p.raw(x,y,t)
 const c=$('curvePlot'),ctx=c.getContext('2d')
 ctx.clearRect(0,0,600,134)
 const plotY=v=>103-91*Math.min(1,Math.abs(v)/42)
 ctx.lineWidth=2;ctx.strokeStyle='#484950'
 ctx.beginPath();ctx.moveTo(0,103);ctx.lineTo(600,103);ctx.stroke()
 const bins=new Float32Array(80)
 for(let i=0;i<map.data.length;i+=47)bins[Math.floor(map.data[i]*80/256)]++
 const max=Math.max(1,...bins)
 ctx.fillStyle='#3a4649'
 for(let i=0;i<80;i++){const h=88*Math.sqrt(bins[i]/max);ctx.fillRect(i*7.5,103-h,6,h)}
 for(let i=0;i<300;i++){
  let t=i/300,r=curve(t)
  ctx.strokeStyle=r<0?'#8bb3ff':'#ffae64';ctx.lineWidth=3
  ctx.beginPath();ctx.moveTo(i*2,plotY(r));ctx.lineTo(2*i+2,plotY(curve((i+1)/300)));ctx.stroke()
 }
 ctx.font='18px sans-serif';ctx.fillStyle='#c7c7cc';ctx.fillText('Далеко',0,129);ctx.fillText('Близко',530,129)
 ctx.fillStyle='#88e4ce';if(z>=0&&z<=1)ctx.fillRect(599*clamp01(z),4,2,101)
}
function useMini(auto,flat){
 if(!map)return
 remember()
 if(auto&&flat&&tab==='depth'&&chosen!=='final'&&chosen!=='photo')applyMap(chosen);
 if(flat){S.A=flatPlane(active().pos);S.active='A';S.dual=false;resetTools()}
 S.mini=true
 if(auto)S.scale=tuneScale(S,map)
 marks=showMap=before=false;selectTab('lens');refresh()
}
$('quickMini').onclick=()=>{
 if(!map)return
 remember();resetTools()
 Object.assign(S,{A:flatPlane(active().pos),active:'A',dual:false,mini:true,scaleSet:true,lesson:null})
 S.scale=tuneScale(S,map);geometryVisible=before=showMap=marks=false;refresh()
}
$('mini').onclick=()=>useMini(false,false)
$('miniFlat').onclick=()=>useMini(false,true)
$('miniAuto').onclick=()=>useMini(true,false)
$('classic').onclick=()=>{remember();S.mini=false;loadAnchors();$('measureBox').open=false;marks=showMap=false;refresh()}
$('mapOpen').onclick=()=>{if(img)$('custom').click()};
$('custom').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||loading)return;
 const current=img;
 try{
  const image=await decodeBlob(f);
  if(img!==current)return;
  if(Math.abs(image.naturalWidth*img.naturalHeight/(image.naturalHeight*img.naturalWidth)-1)>.004)throw Error('Карта и фото имеют разные пропорции');
  const {width:w,height:h,data:p}=readPixels(2048,image);
  const data=new Uint8Array(w*h),levels=new Set();let bad=0;
  for(let i=0;i<w*h;i++){
    const j=i*4;data[i]=p[j];levels.add(p[j]);
    if(Math.abs(p[j]-p[j+1])+Math.abs(p[j]-p[j+2])>8||p[j+3]<255)bad++;
  }
  if(levels.size<2||bad>data.length*.01)throw Error('Нужна непрозрачная карта в оттенках серого');
  S.reverse=false;addSource("external",{w,h,data});
  historyList=[];refresh()
 }catch(err){notify(err.message)}
};
function asBlob(cn,type){return new Promise((ok,no)=>cn.toBlob(blob=>blob?ok(blob):no(Error('Не удалось сохранить файл')),type,.95))}

$('mapSave').onclick=async()=>{
 const cn=document.createElement('canvas');cn.width=map.w;cn.height=map.h;
 const ctx=cn.getContext('2d'),f=ctx.createImageData(map.w,map.h);
 for(let i=0;i<map.data.length;i++){f.data.fill(map.data[i],4*i,4*i+3);f.data[4*i+3]=255}
 ctx.putImageData(f,0,0);saveFile(await asBlob(cn,'image/png'),'tiltlab-depth.png')
};
function saveFile(blob,name){
 const link=document.createElement('a');
 const url=URL.createObjectURL(blob);link.href=url;link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('srcSave').onclick=()=>{if(originalJPEG)saveFile(originalJPEG,fileName.replace(/\.[^.]*$/,'')+'-source.jpg')};
$('checkSeries').onclick=()=>$('series').click();
$('series').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';
 if(!files.length)return;
 $('checkSeries').disabled=true;$('report').hidden=true;
 seriesReport=[];$('results').replaceChildren();
 try{
  for(const f of files){
   $('running').textContent='Проверяю '+(seriesReport.length+1)+' из '+files.length;
   let info;
   try{
    if(f.size>100*1024*1024)throw Error('Файл больше 100 МБ');
    const bytes=new Uint8Array(await f.arrayBuffer());
    info=await compute({type:'scan',bytes},[bytes.buffer]);
   }catch(e){info={status:e.message}}
   seriesReport.push({name:f.name,bytes:f.size,...info});
   const row=document.createElement('div'),name=document.createElement('b');
   name.textContent=f.name;row.append(name,info.status);$('results').append(row);
  }
  $('running').textContent='С картой и JPEG · '+seriesReport.filter(x=>x.geometry).length+' из '+files.length;
  $('report').hidden=false
 }finally{$('checkSeries').disabled=false}
};
$('report').onclick=()=>saveFile(new Blob([JSON.stringify(seriesReport,null,2)],{type:'application/json'}),'Tiltlab-results.json');
function resetExport(){
 if(exportURL)URL.revokeObjectURL(exportURL);
 exportURL=null;exportFile=null;$('process').hidden=false;
 $('share').hidden=$('download').hidden=$('progress').hidden=true;
 $('exportNote').textContent='Копия в sRGB без меток фокуса и координат съёмки.'
}
$('resolution').onchange=$('format').onchange=resetExport;
$('save').onclick=()=>{
 if(!img)return;
 resetExport();
 const options=$('resolution');options.replaceChildren();
 let last='';
 for(const limit of [6144,4096,3840,2560,1600,1080]){
  const [w,h]=dimensions(limit),name=w+' × '+h;if(name===last)continue;
  const tag=w===img.naturalWidth&&h===img.naturalHeight?' · исходный размер':!last?' · максимум':Math.max(w,h)===3840?' · 4K':''
  options.add(new Option(name+tag,limit));last=name
 }
 options.selectedIndex=innerWidth<760&&Math.max(img.naturalWidth,img.naturalHeight)>4096?1:0;
 if(Math.max(...dimensions(+options.value))>4096)$('exportNote').textContent='Максимум 24 Мп. Для экономии памяти выбери 4096 px или меньше.';
 $('export').showModal()
};
$$('.close').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
$('export').onclose=()=>{job?.abort();job=null;resetExport()};
$('process').onclick=async()=>{
 if(exporting)return;
 exporting=true;const task=job=new AbortController();
 const note=$('exportNote'),format=$('format').value;
 $('process').hidden=true;$('progress').value=0;$('progress').hidden=false;
 $('resolution').disabled=$('format').disabled=true;note.textContent='Обработка на устройстве…';
 try{
  const im=readPixels(+$('resolution').value),w=im.width,h=im.height;
  const {out}=await compute({type:'render',src:im.data,w,h,map,state:S,exporting:true},[im.data.buffer],task.signal);
  const cn=document.createElement('canvas');cn.width=w;cn.height=h;
  cn.getContext('2d').putImageData(new ImageData(out,w,h),0,0);
  const blob=await asBlob(cn,'image/'+format);cn.width=cn.height=1;
  if(job!==task)return;
  const filename='Tiltlab-'+Date.now()+'.'+(format==='jpeg'?'jpg':'png');
  exportFile=new File([blob],filename,{type:blob.type});
  const link=$('download');link.href=exportURL=URL.createObjectURL(blob);link.download=filename;
  link.textContent='Скачать '+(blob.size/1048576).toFixed(2)+' МБ';link.hidden=false;
  note.textContent='Готово · '+w+' × '+h+' px';$('share').hidden=!navigator.canShare?.({files:[exportFile]})
 }catch(e){if(job===task){note.textContent=e.message;$('process').hidden=false}}
 finally{exporting=false;$('resolution').disabled=$('format').disabled=false;$('progress').hidden=true}
};
$('share').onclick=async()=>{try{await navigator.share({files:[exportFile]})}catch(e){if(e.name!=='AbortError')$('exportNote').textContent='Используй «Скачать»'}};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{e.preventDefault();if(!document.querySelector('dialog[open]')&&e.dataTransfer.files[0])openImage(e.dataTransfer.files[0])};
$('env').textContent='Локально · '+(typeof WebAssembly==='object'?'WebAssembly · CPU, 1 поток':'WebAssembly недоступен')+' · '+(globalThis.navigator?.gpu?'есть API WebGPU, не используется':'WebGPU не обнаружен');
// Ground truth belongs to the reader. It is never included in any worker message.
let scanFixture=null,benchmark=null;
function validateFusion(){
 benchmark=null;
 const r=sources.filled,s=sources.sgm,scan=scanFixture;
 if(!r||!scan||scan.pair!==s||scan.gt.length!==r.data.length)return;
 let n=0,bad=0,was=0,err=0,prior=0,win=0,loss=0;
 const data=r.strict?s.strictData:s.data,marks=new Uint8Array(s.w*s.h);
 for(let i=0;i<marks.length;i++)if(scan.gt[i]>0&&s.conf[i]<(r.strict?128:26)){
  const delta=v=>Math.abs(s.lo+(s.hi-s.lo)*v/255-scan.gt[i]);
  const a=delta(data[i]),b=delta(r.data[i]);
  n++;prior+=a;err+=b;was+=+(a>3);bad+=+(b>3);
  if(a>3&&b<=3){marks[i]=1;win++}
  else if(a<=3&&b>3){marks[i]=2;loss++}
  else if(b>3)marks[i]=3
 }
 if(!n)return;
 benchmark={n,marks,win,loss,bad,was};
 const f=x=>(100*x/n).toFixed(2)+'%',avg=x=>(x/n).toFixed(2);
 $('laserScore').textContent='KITTI '+scan.id+' · '+mixNames[r.model]+' · '+n+' точек в пропусках';
 $('laserBad').textContent=f(was)+' → '+f(bad);
 $('laserError').textContent='Средняя ошибка '+avg(prior)+' → '+avg(err)+' px. '+(bad>was?'Крупных ошибок стало больше.':bad===was?'Число крупных ошибок не изменилось.':'Крупных ошибок стало меньше.');
 $('laserWin').textContent=win+' исправлено';$('laserLoss').textContent=loss+' добавлено';$('laserBoth').textContent=(bad-loss)+' осталось'
}
function drawLaser(ctx,im,w,h){
 const {marks}=benchmark,out=im.data;
 for(let i=0;i<out.length;i+=4){
  const l=.14*preview.data[i]+.29*preview.data[i+1]+.07*preview.data[i+2];
  out[i]=l;out[i+1]=l+3;out[i+2]=l+7;out[i+3]=255
 }
 ctx.putImageData(im,0,0);
 const s=sources.sgm;
 for(const k of [3,1,2]){
  ctx.fillStyle=['','#36ffce','#ff5076','#f8b74e'][k];
  for(let i=0;i<marks.length;i++)if(marks[i]===k){
   const x=((i%s.w+.5)*w/s.w)|0,y=(((i/s.w|0)+.5)*h/s.h)|0;
   ctx.fillRect(x-1,y-1,3,3)
  }
 }
 $('badge').hidden=false;$('badge').textContent='LiDAR · ошибка > 3 px';overlay()
}
$('showLaser').onclick=()=>{if(benchmark){chosen=right='filled';mode='laser';viewMap()}};
function demoBytes(id){
 const bytes=atob($(id).textContent),data=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
 return data
}
async function openKit(id,now){
 const a=demoBytes(id+'L'),b=demoBytes(id+'R'),w=720,h=a.length/w;
 $('sgmInfo').textContent='Считаю SGM на выровненной паре KITTI…';
 const sgm=await compute({type:'rectified',a,b,w,h});
 if(now!==img||loading||sources.sgm)return;
 sources.sgm=sgm;S.sgm=100;S.strict=false;
 for(const [key,k] of [['ai','v2'],['ai3','v3'],['aif','v4']]){
  sources[key]={w,h,data:demoBytes(id+k)};S[key]=0;S[key+'_seen']=true
 }
 scanFixture={pair:sgm,id,gt:new Float32Array(demoBytes(id+'GT').buffer)};
 $('aiStatus').textContent='Три готовые карты · 770 px. Выбери модель в «Заполнение стерео».';
 $('calcDense').hidden=false;$('calcDense').textContent='Сравнить SGM';
 describeSGM();lab=null;updateMap();compareSGM();refresh();
 $('fillSource').value='aif';await makeFill()
}

let completing=false;
function dropFill(key){
 if(!sources.filled||key&&sources.filled.model!==key)return;
 if(S.filled)S[sources.oppo?'oppo':'sgm']=S.filled;
 benchmark=null;delete sources.filled;S.filled=0;lab=null
}
function repairPanel(){
 $('laser').hidden=!benchmark;
 const active=!!sources.sgm,el=$('fillSource');
 $('repair').hidden=!active;
 if(!active)return;
 const keys=['ai','aif','ai3'].filter(k=>sources[k]);
 if(el.dataset.keys!==keys.join('/')){
  const prev=el.value;el.dataset.keys=keys.join('/');el.replaceChildren();
  for(const k of keys){const opt=document.createElement('option');opt.value=k;opt.textContent=mixNames[k];el.append(opt)}
  el.value=keys.includes(prev)?prev:keys[0]||''
 }
 const r=sources.filled;
 $('fillSelect').hidden=!keys.length;$('makeFill').disabled=!keys.length||completing;
 $('showFill').hidden=!r;$('fillCompare').hidden=!r;
 if(completing)return;
 $('fillNote').textContent=!keys.length?'Сначала построй карту ИИ выше. Стерео уже готово.':!r?(sources.oppo?'Эксперимент OPPO. Меняем только пробелы стерео, максимум на 8 из 255.':'Сохраняем измерения. В пропусках подгоняем ИИ по соседним совпадениям.') :
  mixNames[r.model]+' · '+(r.strict?'строгий':'обычный')+' отбор · '+r.changed.toLocaleString('ru')+' изменений из '+r.gaps.toLocaleString('ru')+' пропусков. '+(sources.oppo?'Сохранена основа OPPO. Лимит ±8 из 255.':'При слабой опоре используется общая привязка ИИ.')+(S.strict!==r.strict?' Порог изменён, пересчитай вариант.':'')
}
async function makeFill(){
 const key=$('fillSource').value,net=sources[key],s=sources.sgm,now=img,strict=S.strict;
 if(completing||!net||!s)return;
 completing=true;repairPanel();$('fillNote').textContent='Согласую шкалы, проверяю соседние участки…';
 let failure='';
 try{
  const {w,h,data,conf,lo,hi,disp,strictData}=s;
  const r=await compute({type:'complete',net:{data:net.data,w:net.w,h:net.h},sgm:{w,h,data,conf,lo,hi,disp,strictData},factory:sources.oppo?{data:sources.oppo.data}:null,strict});
  if(now!==img||s!==sources.sgm||net!==sources[key]||strict!==S.strict)return;
  if(!r.changed)throw Error('Нет участков для коррекции. Исходная карта сохранена.');
  r.model=key;dropFill();sources.filled=r;validateFusion();S.filled=0;historyList=[];lab=null;updateMap();
  left=sources.oppo?'oppo':'sgm';right=chosen='filled';mode='wipe';viewMap();refresh();
  notify('Справа гибрид. Для применения нажми «Взять».')
 }catch(e){if(now===img)failure=e.message}
 finally{completing=false;repairPanel();if(failure){$('fillNote').textContent=failure;notify(failure)}}
}
$('makeFill').onclick=makeFill;
$('showFill').onclick=()=>{chosen=right='filled';mode='conf';viewMap()};
$('fillCompare').onclick=()=>{chosen=right='filled';left=sources.oppo?'oppo':'sgm';pairPreview()};
function confidence(){
 if(chosen==='filled')return sources.filled?.mask;
 if(chosen==='sgm'||chosen==='stack')return lab.maps[chosen]?.conf;
 return sources.stereo?.support||lab.maps.sgm?.conf||lab.maps.stack?.conf
}
function demoFile(src,name){
 const raw=atob(src),data=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
 return new File([data],name,{type:name.endsWith('.png')?'image/png':'image/jpeg'})
}
// Each lesson is a real edit on one bundled map. Only show matching
// examples in-place. Opening another scene uses a separate tab.
const lessons={
 street:['prague','Улица',[[.5,.5]],'Вход в улицу','Сравни машины у входа и памятник внизу. Плоскость параллельна сенсору. Резкие участки могут оказаться на разной высоте кадра.'],
 statue:['prague','Памятник',[[.502,.704]],'Скульптура на площади','Проверь фигуры на постаменте. Мостовая рядом и часть ступеней попадают в резкость, а дальняя улица уходит в размытие.'],
 facade:['prague','Фасад',[[.176,.49],[.357,.409],[.276,.337]],'Наклон по трём точкам','Проследи за окнами слева от края к улице. Наклон удерживает фасад в резкости. Сравни с домом справа на той же высоте. Нажми «Выровнять», чтобы убрать наклон.'],
 crossing:['tokyo','Переход',[[.535,.615]],'Пешеходный переход','Ищи людей у перехода в центре. Ближний дом справа размыт почти по всей высоте. Полоса по горизонтали дала бы резкий фрагмент на стекле.'],
 neon:['tokyo','Вывеска',[[.328,.463]],'Фокус на ближней вывеске','Сравни границы экрана слева и огни за перекрёстком. Обрати внимание, где карта глубины ошибается на светящихся буквах.'],
 night:['moscow','Высотка',[[.472,.79]],'Силуэт на первом плане','Проверь башню внизу по центру. У дыма и вспышек нет надёжной глубины на карте. Это пример ограничения метода.']
}
let demoScene='',scanPoint=null
function listenGuide(){
 const root=$('lessonList')
 root.replaceChildren()
 for(const [k,[scene,label]] of Object.entries(lessons)){
  if(scene!==demoScene)continue
  const b=document.createElement('button');b.textContent=label;b.dataset.lesson=k
  b.onclick=()=>loadLesson(k);root.append(b)
 }
 root.hidden=!root.childElementCount
}
function loadLesson(id){
 const [scene,,points]=lessons[id]
 if(!map||demoScene!==scene)return
 const pins=points.map(pt=>pt.slice())
 const p=pins.length===1?flatPlane(pins[0]):{...solve(pins,map),pins,rule:'three'}
 remember()
 Object.assign(S,{A:p,dual:false,active:'A',mini:true,aperture:2.8,focal:40,front:12,rear:180,anchors:null,lesson:id})
 loadAnchors()
 S.scale=tuneScale(S,map)
 selectTab('focus');$('guides').open=true;refresh()
}
function guideUI(){
 const l=lessons[S.lesson],ok=l&&demoScene===l[0]
 $('lessonText').textContent=ok?l[3]+' · '+l[4]:'Выбери предмет и наведи на него фокус. Бирюза показывает поверхности с малым размытием. Переключись на результат и сравни предметы на разной глубине.'
 for(const b of $$('[data-lesson]'))b.setAttribute('aria-pressed',String(b.dataset.lesson===S.lesson))
}
function readBlur(){
 const enabled=map&&tab==='lens'&&$('inspectBlur').open;
 if(!enabled){scanPoint=null;return}
 const [x,y]=scanPoint||active().pos
 const z=bilinear(map,x,y),p=S.mini?miniOptics(S,map):null
 const r=p?p.raw(x,y,z):radiusAt(S,map)(x,y,z)
 const limit=S.mini?42:S.blur,v=Math.min(Math.abs(r),limit)
 const n=Math.max(...dimensions(6144))
 const d=p?(p.range.calibrated?'По опорам ':'Условно ')+metreText(1/inverseMetres(p.range,z))+' · ':''
 $('blurValue').textContent=d+(isSharp(r)?'в резкости':r>0?'перед фокусом':'за фокусом')+' · радиус '+v.toFixed(2)+' px / 1000'+(Math.abs(r)>limit?' (предел)':'')+' · '+(v*n/1000).toFixed(2)+' px при '+n+' px'+(S.inputBlur?' · добавить '+(addedRadius(v,S.inputBlur)*n/1000).toFixed(2)+' px':'')
 const c=$('trace'),g=c.getContext('2d'),vertical=$('traceAxis').value==='y'
 const test=radiusAt(S,map),samples=Array.from({length:300},(_,i)=>vertical?test(x,(i+.5)/300):test((i+.5)/300,y))
 const top=Math.max(2,Math.ceil(Math.max(...samples.map(Math.abs),v)))
 const Y=r=>105-88*Math.abs(r)/top
 g.clearRect(0,0,600,142);g.fillStyle='#35534f';g.fillRect(0,Y(SHARP_RADIUS),600,105-Y(SHARP_RADIUS))
 for(const [i,a] of samples.entries()){
  g.fillStyle=isSharp(a)?'#87efd2':a>0?'#ffad6b':'#86baff'
  g.fillRect(i*2,Y(a),2,Math.max(1,105-Y(a)))
 }
 g.font='19px sans-serif';g.fillStyle='#eee';g.fillText(top+' px',4,16)
 g.fillText(vertical?'Верх':'Лево',2,134);g.fillText(vertical?'Низ':'Право',532,134)
 g.fillRect(598*(vertical?y:x),13,2,95)
}
$('inspectBlur').ontoggle=()=>{
 if($('inspectBlur').open){$('measureBox').open=false;marks=showMap=before=false}
 scanPoint=null;sync();display()
}
$('traceAxis').onchange=()=>{readBlur();overlay()}
$('endTrace').onclick=()=>selectTab('focus')

async function sceneDemo(id,lesson=null){
 if(loading||exporting||completing)return;
 const kit=id.length===2,title=kit?'KITTI-'+id+'.png':id+'.jpg';
 try{
  const raw=$(id+'Img').textContent;
  await openImage(demoFile(raw,title));
  if(!img||fileName!==title)return;
  const now=img;if(kit)return await openKit(id,now);
  const src=readPixels(1400,await decodeImage('data:image/png;base64,'+$(id+'Map').textContent));
  if(now!==img)return;
  const key='ai';
  sources[key]={w:src.width,h:src.height,data:Uint8Array.from({length:src.width*src.height},(_,i)=>src.data[4*i])};
  S[key]=100;S[key+'_seen']=true;updateMap();lab=null;demoScene=id;listenGuide()
  chosen=right=key;left='photo';mode='wipe';viewMap();refresh();
  if(lesson){
   loadLesson(lesson)
   const query=new URL(location.href).searchParams
   if(query.get('example')===lesson&&query.get('workspace')==='auto'){
    workspace='auto';paintMode();focusView(false);scanCity()
   }else if(lesson==='street'&&query.get('zones')==='1')demoZones()
   else if(query.get('example')===lesson&&query.has('case'))pivotDemo(query.get('case'),Number(query.get('variant')??1))
  }
  if(lesson&&startQuery.get('example')===lesson&&startQuery.has('experiment')){
   gotoWorkspace('lab','color')
   openExperiments(startQuery.get('experiment'))
   if(trial?.spec.grid&&startQuery.get('grid')==='1')$('expGrid').click()
  }
  if(!lesson&&workspace==='lab'){rooms.depth='cards';workflowUI()}
  $('aiStatus').textContent='Встроенная карта · '+mixNames[key]+' · 770 px. Для нового расчёта нажми «Построить карту».';
 }catch(e){notify(e.message)}
}
for(const el of $$('[data-scene]'))el.onclick=()=>sceneDemo(el.dataset.scene);

$('cityDemo').onclick=async()=>{
 await sceneDemo('prague','street')
 if(demoScene!=='prague'||!map)return
 if(workspace==='auto'){focusView(false);scanCity()}
 else if(workspace==='lab')selectTab('depth')
}
// Draft anchors never enter the render worker. Committed coordinates are
// sampled again when the depth map changes, including during A/B previews.
let targetAnchor=-1,draft=[null,null],dirtyAnchors=false;
const anchorInputs=[$('nearM'),$('farM')],anchorButtons=[$('pickNear'),$('pickFar')];
function metreText(d){
 return !Number.isFinite(d)||d>100000?'∞':d.toLocaleString('ru-RU',{maximumFractionDigits:d<10?2:1})+' м'
}
function distanceText(range,z){
 if(!range.calibrated)return '';
 const inv=range.far+(range.near-range.far)*z;
 if(inv<0)return 'за бесконечностью · проверь сдвиг'
 return '≈ '+metreText(1/inv)+(z<range.low||z>range.high?' · вне опор':'')
}
function loadAnchors(){
 dirtyAnchors=false;targetAnchor=-1;
 draft=[0,1].map(i=>S.anchors?.[i].pos||null);
 anchorInputs.forEach((input,i)=>input.value=S.anchors?String(S.anchors[i].m):'')
}
function draftAnchors(){
 return draft.map((pos,i)=>{
  const value=anchorInputs[i].value.trim().replace(',','.');
  return {pos,m:/^\d+(?:\.\d+)?$/.test(value)?Number(value):NaN}
 })
}
function measureUI(){
 const box=$('measureBox'),r=map&&S.anchors?sceneRange(S,map):null;
 $('metricSliders').hidden=!!r?.calibrated;
 $('distanceStatus').hidden=!r;
 if(r){
  const z=median(map,...active().pos)+active().shift/100;
  $('distanceStatus').textContent=r.error?'Калибровка не действует. '+r.error+' Применена шкала из геометрии макета.':'Сцена · фокус '+S.active+' '+distanceText(r,z)+' · по двум точкам'+(r.far<0?'. Отрицательная обратная глубина ограничена бесконечностью.':'');
 }
 if(!box.open||!map)return;
 const pts=draftAnchors();
 const error=draft.every(Boolean)?sceneRange({...S,anchors:pts},map).error:'Укажи обе точки на фотографии.';
 const selecting=targetAnchor>=0;
 anchorButtons.forEach((b,i)=>{
  press(b.id,i===targetAnchor);
  b.textContent=(i?'② Дальний':'① Ближний')+(draft[i]?' · '+Math.round(median(map,...draft[i])*100)+'%':'')
 });
 $('applyMeasure').disabled=selecting||!!error||!dirtyAnchors;
 $('clearMeasure').hidden=!S.anchors;
 $('cancelMeasure').hidden=!selecting&&!dirtyAnchors;
 $('anchorHelp').textContent=selecting?'Коснись '+(targetAnchor?'дальнего':'ближнего')+' объекта на фото.':error||'Проценты показывают близость по карте. За пределами этих точек точность ниже.';
}
function pickAnchor(i){
 targetAnchor=targetAnchor===i?-1:i;
 showMap=before=marks=pinning=false;display();measureUI();workflowUI();
 if(targetAnchor>=0)notify($('anchorHelp').textContent)
}
function placeAnchor(pt){
 const i=targetAnchor;
 draft[i]=pt;dirtyAnchors=true;targetAnchor=draft[1-i]?-1:1-i;
 measureUI();display();workflowUI();
 notify(targetAnchor<0?'Точки выбраны. Введи расстояния и нажми «Применить».':$('anchorHelp').textContent)
}
anchorButtons.forEach((b,i)=>b.onclick=()=>pickAnchor(i));
anchorInputs.forEach(input=>input.oninput=()=>{dirtyAnchors=true;measureUI()});
$('measureBox').ontoggle=()=>{
 if($('measureBox').open)$('inspectBlur').open=false
 if(!$('measureBox').open)loadAnchors();
 measureUI();if(map)display()
};
$('applyMeasure').onclick=()=>{
 const anchors=draftAnchors();
 if(!map||!draft.every(Boolean)||sceneRange({...S,anchors},map).error)return;
 remember();S.anchors=anchors;loadAnchors();marks=before=showMap=false;refresh();notify('Калибровка применена. Коснись фото для проверки расстояния.')
};
$('cancelMeasure').onclick=()=>{loadAnchors();measureUI();display()};
$('clearMeasure').onclick=()=>{remember();S.anchors=null;loadAnchors();refresh()};
function routeTab(id){
 if(tab==='depth'&&id!=='depth'&&chosen!=='final'&&map&&showMap)notify('Сохранена текущая карта. Просмотр завершён.');
 selectTab(id)
}

if(new URL(location.href).searchParams.has('guide')&&!new URL(location.href).searchParams.has('incoming')){window.addEventListener('DOMContentLoaded',startCourse)}else if(gallery.length)openImage(null);else if(standalone){$('intro').hidden=false;$('workbench').hidden=true;$('choose').onclick=()=>$('photo').click()}else startMobile();

const exampleID=new URL(location.href).searchParams.get('example')
if(!new URL(location.href).searchParams.has('guide')&&Object.hasOwn(lessons,exampleID)&&!new URL(location.href).searchParams.has('incoming'))window.addEventListener('DOMContentLoaded',()=>sceneDemo(lessons[exampleID][0],exampleID))

// The full example is loaded only on demand. Never replace a photo
// the user has opened while its assets were in flight.
async function verticalDemo(){
 try{
  const [response,depth]=await Promise.all([fetch('./examples/moscow-vertical.jpg'),decodeImage('./examples/moscow-vertical.png')])
  if(!response.ok)throw Error('Снимок недоступен')
  const file=new File([await response.blob()],'Moscow-2160x3840.jpg',{type:'image/jpeg'})
  if(img||loading)return
  workspace='auto';paintMode()
  await openImage(file)
  if(fileName!==file.name||!img)return
  const src=readPixels(1120,depth)
  if(src.width!==630||src.height!==1120||img.naturalWidth!==2160||img.naturalHeight!==3840)throw Error('Размер примера не совпал')
  sources.ai={w:src.width,h:src.height,W:434,H:770,data:Uint8Array.from({length:src.width*src.height},(_,i)=>src.data[4*i])}
  S.ai=100;S.ai_seen=true;updateMap();lab=null
  $('aiStatus').textContent='Готовая карта V2 Q8 · вход 434 × 770. Фото © Andrey Filippov · CC BY 2.0.'
  selectTab('focus');focusView(false);refresh()
  await scanCity()
 }catch(e){notify('Для загрузки примера 4K нужна сеть. '+e.message)}
}
if(exampleID==='vertical')window.addEventListener('DOMContentLoaded',()=>{if(!startQuery.has('incoming')&&!startQuery.has('guide'))verticalDemo()})
