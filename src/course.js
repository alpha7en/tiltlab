async function startCourse(){
 document.querySelector('header').hidden=true
 $('intro').hidden=$('workbench').hidden=true
 $('course').hidden=false;document.title='Как снять миниатюру · Tiltlab'
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{})
 const chapters=[
 {title:'Почему город кажется маленьким',scene:'street',choices:['Сверху вниз','Поворот 90°','По глубине'],
  aim:'Посмотри на верхние этажи слева и маленькие машины у входа в улицу. Представь два отпечатка одного размера. Что изменится, если развернуть направление размытия?',
  task:'Сначала сравни два направления. Затем выбери «По глубине» и включи «Резкость». Найди участки одного фасада, которые полоса разрезала пополам.',
  why:'Когда взгляд направлен вниз, мостовая обычно удаляется снизу вверх. Размытие в этом направлении согласуется с перспективой. Поворот на 90° почти сохраняет распределение радиусов, но часто противоречит расположению объектов. На площади резкость может огибать памятник и захватывать части разных домов.',
  math:'Meese, Baker и Summers просили отличать реальные железные дороги от макетов 1∶76. В их задаче поворот градиента заметно ослаблял иллюзию. Различие между плавным и почти ступенчатым переходом не было статистически значимым. Здесь два первых варианта используют диски с радиусом 18 |u − 0,5| на 1000 px, где u — доля высоты или ширины. Третий использует карту глубины. В статье были другие сцены и гауссово размытие.'},
 {title:'Одна точка задаёт дистанцию',scene:'statue',choices:['Памятник','Улица','Моя точка'],
  aim:'Плоскость без наклона параллельна сенсору. Для начала выбери маленький объект с читаемым силуэтом. Хорошо работают машина, фигура человека или постамент.',
  task:'Сравни памятник и улицу при одном масштабе. Затем коснись своего объекта. Проверь по маске, что на его глубине осталось резким ещё что-то.',
  why:'Дистанция измеряется вдоль оси камеры. Разные части кадра могут лежать на одной плоскости, даже если на экране между ними целый дом. Два отдельных бирюзовых островка сами по себе нормальны. Резкий разрыв посреди ровной стены стоит сверить с глубиной.',
  math:'В этом упражнении касание задаёт медиану близости вокруг точки. Карта предполагает линейную зависимость от 1/Z. В редакторе две известные осевые дистанции позволяют уточнить шкалу. Один снимок и относительная карта не определяют абсолютный размер города.'},
 {title:'Почему диафрагма меняет резкость',scene:'street',choices:['ƒ/2','ƒ/4','ƒ/8'],
  aim:'Сохраним 40 мм, позицию фокуса и масштаб 1∶32. Угадай, во сколько раз уменьшится пятно от одной фары при переходе с ƒ/2 на ƒ/4.',
  task:'Посмотри на размер пятна в контрольной точке на памятнике. Переключай диафрагму при включённой маске или разрезе. Сравни, насколько расширилась зона резкости.',
  why:'При удвоении числа N диаметр входного зрачка f/N уменьшается вдвое. Настолько же уменьшается геометрический радиус до ограничения рендера. Доля резких пикселей может измениться совсем иначе. Она зависит от распределения глубин в самом кадре.',
  math:'Для тонкой линзы 1/f = 1/Z + 1/v. Лучи от точки сходятся на расстоянии v от линзы. На сенсоре в положении v₀ сечение пучка имеет радиус r = f/(2N) · |1 − v₀/v|. После подстановки r = f² |1/Z − 1/Z₀| / [2N (1 − f/Z₀)]. Все длины в мм. Для радиуса на 1000 px умножь на 1000/36. Граница маски 0,6 px условна, само размытие непрерывно.'},
 {title:'Что меняет масштаб макета',scene:'crossing',choices:['1∶12','1∶24','1∶48'],
  aim:'Мысленно уменьши весь перекрёсток вместе с расстоянием до него. Сохрани положение людей в кадре. Что произойдёт с ближайшим зданием справа?',
  task:'Сравни три масштаба при ƒ/2,8. Найди самый сильный вариант, при котором пешеходы ещё читаются. Если всё выглядит как мутное стекло, вернись на один шаг.',
  why:'Уменьшение всех дистанций увеличивает разности обратных дистанций. Объектив и зрачок остаются большими относительно модели. В опыте зрителя такой рисунок часто связан со съёмкой вблизи.',
  math:'Вместо исходной дистанции в метрах Z в расчёт поступает 1000 Z/K миллиметров для масштаба 1∶K. Радиус растёт примерно пропорционально K, пока дистанция много больше f. Вблизи фокусного расстояния появляется поправка. Это симуляция при фиксированной композиции. Реальный объектив при фокусировке может менять поле зрения.'},
 {title:'Как наклонить плоскость',scene:'facade',choices:['Одна точка','Две точки','Три точки'],
  aim:'Хочется оставить резким ряд окон, который уходит в глубину. Сколько точек задают такой фокус однозначно?',
  task:'Начни с одной опоры слева. Сравни две и три. Теперь укажи на фото три свои точки на том же фасаде, разнеси их по ширине и высоте. Открой разрез и проверь, где совпадают жёлтая и бирюзовая линии.',
  why:'Одна точка фиксирует глубину при заданном наклоне. Через две проходит целое семейство плоскостей, поэтому редактор выбирает наименьший наклон в координатах сенсора. Третья точка вне прямой фиксирует оставшуюся степень свободы. Если окно попало на отражение, попробуй стену рядом.',
  math:'Подставь X = x Z и Y = y Z в уравнение плоскости aX + bY + cZ = d. Получится 1/Z = (ax + by + c)/d. Поэтому мы подгоняем линейную функцию обратной глубины. При физическом наклоне продолжения плоскостей сенсора, линзы и резкого объекта пересекаются по одной прямой — принцип Шаймпфлюга. Реальный клин ГРИП зависит и от диафрагмы. Здесь вытягивание диска приближено.'},
 {title:'Вдоль улицы или поперёк',scene:'street',choices:['Сюжет','Улица','Фасад'],
  aim:'На улице видна перспектива, на стенах — ряды окон. Эти ориентиры подсказывают разные плоскости. Самая большая область резкости редко даёт самый выразительный макет.',
  task:'Сравни решения автомата. У «Улицы» на маске найди поперечную область фокуса. У «Фасада» проследи, как резкость уходит вдаль. Реши, что здесь главный сюжет.',
  why:'Если фокус совпадёт со всей мостовой, пропадёт заметная смена резкости по мере удаления. «Улица» сохраняет часть перепада. «Фасад» допускает более сильный поворот ради стены. В редакторе включи «Геометрия», чтобы увидеть, на какие участки опирается расчёт.',
  math:'Земля и фокус задаются двумя линейными функциями близости. Их разность равна нулю на линии пересечения. На земле поперёк этой линии меняется дефокус. Для варианта «Улица» редактор ограничивает отклонение направления этого изменения от градиента глубины земли. Численный допуск — инженерное решение. Исследование Meese не задаёт оптимальный угол. Для каждой карточки автомасштаб рассчитан отдельно.'},
 {title:'Цвет меняет ощущение масштаба',scene:'neon',choices:['Нейтрально','Только цвет','Цвет и тон'],
  aim:'Оставь плоскость и оптику прежними. Сравни вывески и цвет машин. Какой вариант больше похож на крашеные детали диорамы?',
  task:'Переключи три варианта. С маской проверь, что положение резкости одинаковое. На ярком неоне обрати внимание на потерю оттенков.',
  why:'В экспериментах Kawamura и Komori, а также Qian и соавторов усиление цветности увеличивало ощущение макета. Влияние светлоты зависело от насыщенности. Эффект индивидуален. В редакторе настрой «Цвет → Окраска макета», оставляя запас в светах.',
  math:'Здесь в двух цветных вариантах используется одинаковое прибавление цветности в полутонах. Последний немного затемняет полутона и учитывает оставшийся запас каналов. Это авторская обработка sRGB. Она не копирует шкалу Photoshop из исследований. Снижение контраста вдали может дополнительно сообщать о расстоянии, но из этого не следует, что любому снимку полезен сильный контраст.'},
 {title:'Где ошибается карта',scene:'night',choices:['Глубина','Фото','Эффект'],
  aim:'Сравни силуэт башни, дым и огни. Что из этого можно описать единственным расстоянием в каждом пикселе?',
  task:'Начни с карты. Найди края, не совпадающие с фото. Затем посмотри эффект и маску на границе башни. Прежде чем усиливать боке, реши, стоит ли сменить карту.',
  why:'Дым полупрозрачен, в окне есть отражения, а фон за башней скрыт. Даже идеальная тонкая линза не восстановит потерянные данные. На своём фото сравни две карты, поставь точку глубже внутри объекта, проверь результат на силуэте и только тогда увеличивай масштаб.',
  math:'Для проверки раздели причины. Скачок радиуса на гладкой стене указывает на карту или наклон. Пятно упирается в предел 42 px / 1000 — ослабь эффект. Ореол возле резкого объекта при корректной глубине может быть ошибкой восстановления перекрытий. Сгоревшие фары в JPEG не хранят реальную яркость. В редакторе «Световые блики» лишь оценивают её.'}
 ]
 let i=0,mode=0,view='',token=0,custom=[],selected=null,scene=null,plan=null
 const menu=$('lessonMenu'),canvas=$('studyImage')
 for(const [n,c] of chapters.entries())menu.add(new Option((n+1)+' · '+c.title,n))
 // Plot the same field and aperture tolerance that the renderer uses.
 // Along a screen line the focus surface is affine in inverse distance.
 const slice=$('studySlice'),plot=$('studyChart'),cut=$('studyCut'),axis=$('studyAxis')
 let current,probe=.5
 function drawSlice(){
  if(!current)return
  const {m,s,opt,frame}=current,g=canvas.getContext('2d'),{width:w,height:h}=canvas
  g.putImageData(frame,0,0)
  if(!slice.open||slice.hidden)return
  const u=cut.value/100,horizontal=axis.value==='x',xy=t=>horizontal?[t,u]:[u,t]
  cut.style.setProperty('--pct',cut.value+'%')
  const point=t=>{const [x,y]=xy(t);return [w*x,h*y]}
  g.save();g.beginPath();g.moveTo(...point(0));g.lineTo(...point(1))
  g.lineWidth=4;g.strokeStyle='#0009';g.stroke();g.lineWidth=2;g.strokeStyle='#ffffff';g.stroke()
  g.beginPath();g.arc(...point(probe),7,0,Math.PI*2);g.fillStyle='#ffbf50';g.fill();g.stroke();g.restore()
  const c=plot.getContext('2d'),W=plot.width,H=plot.height
  const [a,b,d]=plane(s.A,m),q=t=>{const [x,y]=xy(t);return a+b*x+d*y}
  const z=t=>bilinear(m,...xy(t)),eps=(opt.A.closest-opt.A.at)/(opt.inv(1)-opt.inv(0))
  const top=Math.max(1,q(0),q(1))+.05,bot=Math.min(0,q(0),q(1))-.05
  const Y=v=>H*(top-v)/(top-bot)
  c.clearRect(0,0,W,H)
  for(let k=0;k<5;k++){
   c.fillStyle='#ffffff22';c.fillRect(0,Y(k/4),W,1);c.fillRect(W*k/4,0,1,H)
  }
  c.beginPath()
  for(const [t,sign] of [[0,1],[1,1],[1,-1],[0,-1]])c.lineTo(t*W,Y(q(t)+sign*eps))
  c.closePath();c.fillStyle='#ffbd553d';c.fill()
  c.strokeStyle='#ffbd55';c.lineWidth=3;c.beginPath();c.moveTo(0,Y(q(0)));c.lineTo(W,Y(q(1)));c.stroke()
  c.strokeStyle='#83ffe9';c.beginPath()
  for(let x=0;x<=W;x++)c.lineTo(x,Y(z(x/W)))
  c.stroke()
  c.fillStyle='#fff9';c.fillRect(probe*W-1,0,2,H)
  for(const [v,ink] of [[q(probe),'#ffbd55'],[z(probe),'#83ffe9']]){
   c.fillStyle=ink;c.beginPath();c.arc(probe*W,Y(v),7,0,Math.PI*2);c.fill()
  }
  const r=opt.raw(...xy(probe),z(probe)),status=isSharp(r)?'в резкости':r>0?'перед фокусом':'за фокусом'
  $('studyProbe').textContent=(horizontal?'Слева направо':'Сверху вниз')+' · '+Math.round(probe*100)+'% · '+status+' · r = '+Math.abs(r).toFixed(2).replace('.',',')+' px / 1000'+(Math.abs(r)>42?' (рендер ограничен)':'')
 }
 slice.ontoggle=cut.oninput=axis.onchange=drawSlice
 plot.onclick=e=>{
  const box=plot.getBoundingClientRect()
  probe=Math.max(0,Math.min(1,(e.clientX-box.left)/box.width));drawSlice()
 }
 plot.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault();probe=Math.max(0,Math.min(1,probe+(e.key==='ArrowLeft'?-.01:.01)));drawSlice()
 }
 const assets=new Map()
 async function load(name){
  if(!assets.has(name))assets.set(name,(async()=>{
   const [image,depth]=await Promise.all(['Img','Map'].map(k=>decodeImage('data:image/'+(k==='Img'?'jpeg':'png')+';base64,'+$(name+k).textContent)))
   const pic=readPixels(800,image),z=readPixels(1400,depth)
   return {pic,m:{w:z.width,h:z.height,data:Uint8Array.from({length:z.width*z.height},(_,k)=>z.data[k*4])}}
  })())
  return assets.get(name)
 }
 function chapter(n){
  i=(n+chapters.length)%chapters.length;mode=0;custom=[];selected=null;view='';scene=plan=null
  current=null;slice.open=false;slice.hidden=i===0;probe=.5;axis.value=i===4?'x':'y';cut.value=i===4?'43':'50'
  menu.value=i
  history.replaceState(null,'','?guide='+(i+1))
  const c=chapters[i]
  $('lessonCount').textContent=(i+1)+' / '+chapters.length
  for(const [id,key] of Object.entries({Title:'title',Aim:'aim',Do:'task',Why:'why',Math:'math'}))$('study'+id).textContent=c[key]
  $('studyAnswer').open=$('studyTheory').open=false
  $('studyOpen').href='?example='+c.scene
  $('studyNext').textContent=i===chapters.length-1?'К началу':'Дальше →'
  $('studyPrev').disabled=!i
  $('studyChoices').replaceChildren()
  c.choices.forEach((label,k)=>{
   const b=document.createElement('button');b.textContent=label
   b.onclick=()=>{mode=k;if(view!=='mask'||i===7)view='';custom=[];update()}
   $('studyChoices').append(b)
  })
  canvas.style.cursor=[1,4].includes(i)?'crosshair':'default'
  window.scrollTo(0,0);update()
 }
 function update(){show().catch(e=>{$('studyBusy').textContent=e.message})}
 async function show(){
  const id=++token,c=chapters[i],name=lessons[c.scene][0]
  $('studyBusy').textContent='Расчёт…'
  const loaded=await load(name)
  if(token!==id)return
  scene=loaded
  const {pic,m}=loaded,{width:w,height:h}=pic
  const s={...defaults(),sat:0,contrast:0,scale:[32,26,32,24,22,32,23,19][i]}
  s.A=flatPlane(lessons[c.scene][2][0])
  let pins=[s.A.pos],screen=i===0&&mode<2,depth=m
  let tip=''
  if(screen){
   const w=pic.width,h=pic.height
   depth={w,h,data:Uint8Array.from({length:w*h},(_,j)=>Math.round(255*(mode?(j%w+.5)/w:((j/w|0)+.5)/h)))}
   Object.assign(s,{mini:false,blur:18,near:100,far:100,aperture:2.8,fade:100,curve:100,occlusion:0})
  }
  if(i===1){s.A=flatPlane(mode===0?[.502,.704]:mode===1?[.5,.5]:selected||[.5,.5]);pins=[s.A.pos];tip='Коснись детали, чтобы перевести фокус.'}
  if(i===2)s.aperture=[2,4,8][mode]
  if(i===3)s.scale=[12,24,48][mode]
  if(i===4){
   pins=custom.length?custom:lessons.facade[2].slice(0,mode+1)
   const n=pins.length
   s.A=n===3?solve(pins,m):n===2?throughTwo(pins,m):flatPlane(pins[0])
   tip=custom.length&&n<3?'Укажи точку '+(n+1)+' из 3.':'Коснись фото, чтобы начать свои три точки.'
  }
  if(i===5){
   const proposed=plan||await compute({type:'city',map:m,pic,state:s})
   if(id!==token)return
   plan=proposed
   if(plan.problem)throw Error(plan.problem)
   const keys=['subject','road','wall']
   for(const [k,b] of [...$('studyChoices').children].entries())b.disabled=!plan.variants.some(v=>v.key===keys[k])
   const v=plan.variants.find(t=>t.key===keys[mode])||plan.variants[0]
   mode=keys.indexOf(v.key);s.A=v.A;s.scale=v.scale;pins=[s.A.pos]
   tip='У каждого варианта свой автомасштаб. Включи маску для сравнения.'
  }
  if(i===6){s.paint=mode?80:0;s.chromaOnly=mode===1}
  const zView=i===7&&mode===0&&!view
  const sourceView=view==='source'||(i===7&&mode===1&&!view)
  ;[...$('studyChoices').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===mode)))
  press('studySource',sourceView);press('studyMask',view==='mask')
  const test=radiusAt(s,depth),opt=s.mini?miniOptics(s,m):null
  let out=pic.data
  if(!view&&!zView&&!sourceView){
   out=(await compute({type:'render',src:pic.data,w,h,map:depth,state:s})).out
   if(id!==token)return
  }else if(view==='mask'||zView){
   out=new Uint8ClampedArray(pic.data)
   for(let j=0;j<w*h;j++){
    const x=(j%w+.5)/w,y=((j/w|0)+.5)/h,r=test(x,y)
    const ink=isSharp(r)?[83,255,194]:r>0?[255,153,50]:[80,145,255]
    for(let k=0;k<3;k++)out[4*j+k]=zView?255*bilinear(m,x,y):.56*out[4*j+k]+.44*ink[k]
   }
  }
  canvas.width=w;canvas.height=h
  const g=canvas.getContext('2d');g.putImageData(new ImageData(out,w,h),0,0)
  function dot([x,y],label,color){
   g.fillStyle=color;g.strokeStyle='#141721';g.lineWidth=2;g.beginPath();g.arc(w*x,h*y,11,0,7);g.fill();g.stroke()
   g.fillStyle='#15151a';g.font='bold 14px system-ui';g.textAlign='center';g.fillText(label,w*x,h*y+5)
  }
  if(!screen&&!zView&&!sourceView&&i!==6)pins.forEach((p,k)=>dot(p,String(k+1),'#ffbd55'))
  let metric=screen?'Учебная полоса · радиус от 0 до 9 px / 1000':'40 мм · ƒ/'+s.aperture+' · 1∶'+opt.K+' · наклон '+(opt.A.approx?'вне модели':opt.A.angle.toFixed(1)+'°')
  if(i===2){const pt=[.502,.704];if(view!=='source')dot(pt,'R','#8cf2df');metric+=' · R = '+Math.abs(test(...pt)).toFixed(2)+' px / 1000'}
  if(view==='mask')tip='Бирюза — резкость, синий — за фокусом, оранжевый — перед ним.'
  current=opt?{m,s,opt,frame:g.getImageData(0,0,w,h)}:null
  slice.hidden=!current
  drawSlice()
  $('studyBusy').textContent='';$('studyMetric').textContent=metric;$('studyTip').textContent=tip
 }
 canvas.onclick=e=>{
  if(!scene||![1,4].includes(i))return
  const r=canvas.getBoundingClientRect(),pt=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]
  if(i===1){mode=2;selected=pt}
  else{
   if(custom.length===3)custom=[]
   const tmp=[...custom,pt]
   try{if(tmp.length===2)throughTwo(tmp,scene.m);if(tmp.length===3)solve(tmp,scene.m)}catch(e){$('studyTip').textContent=e.message;return}
   custom=tmp;mode=tmp.length-1
  }
  if(view==='source')view=''
  update()
 }
 menu.onchange=()=>chapter(+menu.value)
 $('studyNext').onclick=()=>chapter(i+1);$('studyPrev').onclick=()=>chapter(i-1)
 $('studyReset').onclick=()=>chapter(i)
 for(const k of ['Source','Mask'])$('study'+k).onclick=()=>{
  if(i===7&&mode===1&&!view&&k==='Source')mode=2
  else view=view===k.toLowerCase()?'':k.toLowerCase()
  update()
 }
 const n=Number(new URL(location.href).searchParams.get('guide'))
 chapter(n>=1&&n<=chapters.length&&Number.isInteger(n)?n-1:0)
}
