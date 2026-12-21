// Object coordinates in the vertical section: Z normal to the sensor,
// Y down along the sensor. The centre ray remains focused through B.
function cameraPlane(s,m,pct){
 const f=s.focal,cs=Math.sqrt(.75),sn=.5
 const z0=1/miniOptics(s,m).A.at
 const k=pct/300*cs/sn,alpha=Math.asin(f*k/z0)
 const v=f/(Math.cos(alpha)-f/z0)
 const slope=s.scale/1000*(1/s.front-1/s.rear)
 const sy=100*k*36*m.h/Math.max(m.w,m.h)/(z0*v*slope)
 const A={...s.A,sy},opt=miniOptics({...s,A},m)
 const nx=cs-k*sn,ny=sn+k*cs
 // x,y in units of Z0 relative to the camera, y positive down.
 const radius=(x,y)=>Math.abs((1-nx*x-ny*y)/(cs*x+sn*y))*1000*f*v/(72*s.aperture*z0)
 return {A,opt,e:.6*72*s.aperture*z0/(1000*f*v),alpha,z0,v,k,nx,ny,radius,cs,sn}
}
function labPen(canvas,w,h){
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d')
 g.fillStyle='#10151c';g.fillRect(0,0,w,h)
 function path(points,col,width=3,fill=false,dash=[]){
  g.beginPath();g.setLineDash(dash)
  for(const p of points)g.lineTo(...p)
  if(fill){g.closePath();g.fillStyle=col;g.fill()}
  else{g.strokeStyle=col;g.lineWidth=width;g.stroke()}
  g.setLineDash([])
 }
 const line=(a,b,c,d,e)=>path([a,b],c,d,false,e)
 function label(t,x,y,c='#d5dce7',size=26,align='left'){
  g.fillStyle=c;g.textAlign=align;g.font='500 '+size+'px system-ui';g.fillText(t,x,y)
 }
 function dot(x,y,c,r=7){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()}
 return {g,path,line,label,dot}
}
const labGold='#ffc256',labBlue='#80baff',labMint='#87ead2'
const labNum=(x,n=1)=>x.toFixed(n).replace('.',',')
function streetSection(canvas,t){
 const {g,path,line,label,dot}=labPen(canvas,800,340)
 const {cs,sn,nx,ny,alpha,radius}=t,X=100,Y=60,K=410,B=X+K*cs,H=Y+K*sn
 const p=(x,y)=>[X+K*x,Y+K*y]
 g.fillStyle='#222e39';g.fillRect(0,H,800,340-H)
 line([0,H],[800,H],'#79919d',4)
 for(let i=0;i<10;i++)line([i*90,H+2],[i*90-17,H+16],'#3a4957')
 line([X,Y],p(1.7*cs,1.7*sn),'#788793',2,[9,9])
 function planeMark(x,y,angle,L,col){
  const u=L*Math.sin(angle),v=L*Math.cos(angle)
  line([x-u,y+v],[x+u,y-v],col,8)
 }
 planeMark(X-30*cs,Y-30*sn,Math.PI/6,40,labBlue)
 planeMark(X,Y,Math.PI/6+alpha,33,labMint)
 label('Матрица',14,128,labBlue,24);label('Линза',126,70,labMint,24)
 // Edges of the tolerance wedge in the field of the analytical lens.
 const e=t.e
 let polygon=[[0,-Y/K],[(800-X)/K,-Y/K],[(800-X)/K,(H-Y)/K],[0,(H-Y)/K]]
 for(const sign of [-1,1]){
  const distance=([x,y])=>sign*(1-nx*x-ny*y)-e*(cs*x+sn*y)
  const clipped=[]
  for(const [j,a] of polygon.entries()){
   const b=polygon[(j+1)%polygon.length],u=distance(a),v=distance(b)
   if(u<=0)clipped.push(a)
   if((u<=0)!==(v<=0))clipped.push(a.map((x,i)=>x+(b[i]-x)*u/(u-v)))
  }
  polygon=clipped
 }
 path(polygon.map(([x,y])=>p(x,y)),'#ffbf503b',0,true)
 const col=r=>isSharp(r)?labMint:'#d5dce7'
 line([B-900*ny,H+900*nx],[B+900*ny,H-900*nx],labGold,4)
 const person=col(radius(cs,sn-.08))
 line([B,H-7],[B,H-24],person,6)
 line([B-8,H-19],[B+8,H-19],person,4)
 dot(B,H-.08*K,'#10151c',9);dot(B,H-.08*K,person,6)
 for(const [x,name] of [[.64,'A'],[cs,'B'],[1.22,'C']]){
  const px=p(x,sn)[0]
  dot(px,H,'#111820',12);dot(px,H,col(radius(x,sn)),8)
  label(name,px,313,col(radius(x,sn)),27,'center')
 }
 label('Фокус',775,39,labGold,25,'right')
 label('Вид сбоку',18,313,'#b0c0d3',22)
}
function rayDiagram(canvas,mode){
 const {g,line,dot,label}=labPen(canvas,900,520)
 const Z=mode===2?140:200,h=mode===0?0:21,v=50,f=40
 const P=(x,y)=>[628+x*2.75,256-y*6.6],v1=f*Z/(Z-f)
 const obj=P(-Z,h)
 line([35,256],[870,256],'#647587',2,[7,8])
 line([78,73],[78,435],labGold,4)
 line([628,129],[628,383],labMint,9)
 line(P(v,25),P(v,-25),labBlue,6)
 for(const k of [-10,0,10]){
  const y=x=>k+x*((k-h)/Z-k/f)
  line(obj,P(0,k),'#f5c269cc',3)
  line(P(0,k),P(81,y(81)),'#f5c269cc',3)
  dot(...P(v,y(v)),labBlue,4)
 }
 dot(...obj,labGold,9);dot(...P(v1,-h*v1/Z),labMint,7)
 label('Стена',78,48,labGold,28,'center');label('Линза',628,103,labMint,28,'center')
 label('Матрица',768,65,labBlue,28,'center')
 label('Z = '+Z+' мм',obj[0]+15,389,'#d0d9e5',25)
 label(mode===2?'Пучок сходится за матрицей':'Пучок сходится на матрице',450,473,labMint,30,'center')
 return 'Точка встречи за линзой · '+labNum(v1,2)+' мм   /   матрица · 50 мм'
}
function buildingDiagram(canvas,mode){
 const {g,line,path,label}=labPen(canvas,900,550)
 const beta=mode===1?19*Math.PI/180:0,c=Math.cos(beta),s=Math.sin(beta),shift=mode===2?9:0
 // Vertical sensor span 24 mm, f=24 mm. Facade is 24 m away.
 const proj=(x,y,z=24)=>[279+17*24*x/(z*c+y*s),262-17*(24*(y*c-z*s)/(z*c+y*s)-shift)]
 g.save();g.beginPath();g.rect(14,58,530,408);g.clip()
 g.fillStyle='#2c465b';g.fillRect(14,58,530,408)
 const facade=(x0,x1,y0,y1,color)=>path([proj(x0,y0),proj(x0,y1),proj(x1,y1),proj(x1,y0)],color,0,true)
 facade(-8,8,-2,20,'#d8b58d')
 for(let j=0;j<7;j++){
  facade(-8,8,j*3-2,j*3-1.8,'#a57d62')
  for(let i=-3;i<=3;i++){
   const a=i*2.15
   facade(a-.73,a+.73,j*3-1.45,j*3+.55,(i+j)%4?'#27303b':'#f6d088')
  }
 }
 facade(-8.4,8.4,19.45,20,'#ffbd55')
 for(const x of [-8,8])line(proj(x,-2),proj(x,20),labMint,5)
 g.restore()
 label('Вид в кадре',20,37,'#dce5ed',26);label('Сбоку',600,37,'#dce5ed',26)
 line([565,420],[890,420],'#819099')
 line([828,420],[828,222],'#d8b58d',15)
 const mid=402-216*Math.tan(beta)
 line([612,402],[828,mid],'#92a4b4',2,[6,6])
 for(const r of [-.5,.5]){
  const slope=Math.tan(beta+Math.atan(r+shift/24))
  line([612,402],[828,402-216*slope],'#7792a7',2)
 }
 line([612-30*s,402-30*c],[612+30*s,402+30*c],labBlue,6)
 line([828-215*s,mid-215*c],[828+86*s,mid+86*c],labGold,4)
 label('Матрица',577,110,labBlue,25);label('Фокус',577,150,labGold,25)
 label('Камера '+(mode===1?'↑ 19°':'0°')+'   ·   shift '+shift+' мм',450,517,labMint,27,'center')
 return 'Ширина крыши к основанию · '+labNum(100*(24*c-2*s)/(24*c+20*s),0)+'%'
}

async function startCourse(){
 document.querySelector('header').hidden=true
 $('intro').hidden=$('workbench').hidden=true
 $('course').hidden=false;document.title='Как снять миниатюру · Tiltlab'
 if('serviceWorker' in navigator&&isSecureContext)registerEditor().catch(()=>{})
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
  math:'Для проверки раздели причины. Скачок радиуса на гладкой стене указывает на карту или наклон. Пятно упирается в предел 42 px / 1000 — ослабь эффект. Ореол возле резкого объекта при корректной глубине может быть ошибкой восстановления перекрытий. Сгоревшие фары в JPEG не хранят реальную яркость. В редакторе «Световые блики» лишь оценивают её.'},
 {"title":"С крыши на площадь. Куда попадает фокус?","scene":"street","choices":["Обычный","Вдоль земли","Обратный"],"aim":"Ты стоишь на крыше и направляешь камеру вниз. Человек стоит на резкой брусчатке. Будет ли резким его лицо? Сначала предскажи ответ, затем проследи за жёлтой линией на схеме сбоку.","task":"Сохраняй фокус на ботинках в B. Выбери «Вдоль земли», затем «Обратный». Когда резкими станут точки A и C? Когда в резкости окажутся и лицо, и ботинки? Проверь маску «Резкость» на Праге.","why":"У обычной камеры сенсор и плоскость точной фокусировки параллельны. Когда камера смотрит вниз, обе наклонены к мостовой. Лицо выше ботинок и при таком ракурсе ближе вдоль оси. Оно может выйти из ГРИП. Полоса на дороге возникает там, где плоскость фокуса пересекает землю. На балконе эта же плоскость проходит уже в другом месте.","math":"В координатах камеры Z направлена вперёд по нормали к сенсору, Y — вниз вдоль сенсора. Для тонкой линзы, наклонённой вниз на α с сохранением фокуса в (0, Z₀), имеем Z/Z₀ + Y sin α/f = 1. Поворот плоскости относительно матрицы равен arctan(Z₀ sin α/f). Поэтому градус на шкале объектива может дать десятки градусов в сцене. Если продолжить сенсор, плоскость линзы и плоскость фокуса, они пересекутся по одной прямой. Это условие Шаймпфлюга. Одного угла недостаточно, наводкой нужно ещё выставить Z₀. Обозначим высоту камеры над землёй через H, угол взгляда вниз через β. Чтобы совместить фокус с землёй, нужны Z₀ = H/sin β и sin α = f cos β/H. Для вертикали через B нужно sin α = −f tan β/Z₀. Поворачивая линзу, здесь мы одновременно компенсируем сдвиг фокуса наводкой. Ближняя и дальняя границы допустимого пятна расходятся клином. На схеме он показан полупрозрачным золотым цветом."},
 {"title":"Почему фокус — плоскость, а не сфера","scene":"street","choices":["На оси","Выше оси","Ближе"],"aim":"Поставь камеру перед плоской стеной с надписями. Расстояние по прямой до верхней надписи больше, чем до центральной. Отчего же обе получаются одинаково резкими?","task":"Переключи точку с оси на верх стены. Следи за местом встречи трёх лучей справа от объектива. Затем поднеси верхнюю надпись ближе, оставив камеру на месте.","why":"Каждая светящаяся точка посылает целый пучок лучей. Плоская матрица регистрирует его сечение. В идеальной тонкой линзе место встречи вдоль оси определяется осевой глубиной Z. Изменение высоты точки меняет высоту изображения. Поэтому все точки стены при одинаковом Z дают резкие изображения на той же плоской матрице. У реального объектива кривизна поля и аберрации могут смягчить углы.","math":"Пусть луч пересекает линзу на высоте h, а точка находится на высоте Y. За линзой на расстоянии v высота луча равна −vY/Z + h(1 + v/Z − v/f). Для резкой точки все лучи должны встретиться при любом h. Обнуляем коэффициент при h и получаем 1/Z = 1/f − 1/v. Так фиксированная матрица выбирает единственное Z. На рисунке параксиальная линза 40 мм, ƒ/2, Z₀ = 200 мм, v = 50 мм. Вертикальный масштаб увеличен."},
 {"title":"Поднять камеру, сдвинуть или наклонить объектив?","scene":"facade","choices":["Ровно","Камера вверх","Shift ↑"],"aim":"Ты снимаешь дом с тротуара. Крыша не входит в кадр, а вертикали нужны прямыми. Как захватить верхние этажи и что при этом произойдёт с плоскостью фокусировки?","task":"Сравни одно здание с одной позиции. Следи за шириной верхнего ряда окон и за тем, попадают ли крыша и первый этаж в кадр. На схеме справа синим показана матрица, жёлтым — фокус.","why":"Поворот всего корпуса вверх меняет ориентацию матрицы относительно фасада. Плоскость фокусировки поворачивается вместе с ней. Сдвиг shift выбирает другую часть круга изображения при сохранении ориентации. Поэтому архитекторы могут включить крышу и сохранить вертикали параллельными. Если же дом уходит вдаль вдоль улицы и нужно удержать ряд окон, пригодится поворот объектива вокруг вертикальной оси — swing, как в главе 5.","math":"Прямая проекция для точки (X,Y,Z), где Y направлена вверх. При подъёме камеры на β глубина точки становится Z′ = Z cos β + Y sin β. Ширина на сенсоре пропорциональна 1/Z′. Верх дома оказывается уже. При shift к координате изображения прибавляется постоянное смещение, масштаб по высоте не меняется. На схеме центр проекции фиксирован, смещено окно кадра. Малый параллакс при физическом перемещении объектива и пределы круга изображения опущены."},
 {title:'Tilt · когда наклонять вдоль улицы',scene:'street',choices:focusCases[0].labels,
  aim:'Нужны сразу две детали на разных глубинах. В Праге это человек у входа на площадь (1) и дальняя машина в переулке (2). Точка 3 лежит перед ними. Как получить серию резких машин, оставив боковые дома мягкими?',
  task:'Сравни «Без наклона» и «Вдоль улицы». Посмотри на радиусы 2 и 3, затем включи маску. Попробуй «Поперёк». Следи за машиной в глубине при неизменном положении точки 1.',
  why:'При съёмке сверху нижняя часть мостовой обычно ближе. Поворот линзы вокруг горизонтальной оси позволяет навести нижнюю часть кадра ближе, верхнюю дальше. Так часто снимают дорогу, накрытый стол или клумбу. Если важен только человек на площади, поверни в обратную сторону. Фокус быстрее разойдётся с дорогой, и дальние машины потеряют резкость.',
  math:'В редакторе выбери «2 точки», укажи две детали на разных высотах кадра и нажми «Вертикальный». Фокус меняется по y. Его наклон равен разности близостей, делённой на разность высот. У почти горизонтальной пары задача плохо обусловлена. В примере обратный вариант берёт −45% этого наклона. Это творческое сравнение, без утверждения об оптимальном угле.'},
 {title:'Swing · как удержать уходящий фасад',scene:'facade',choices:focusCases[1].labels,
  aim:'Смотри на левый ряд домов. Ближнее окно 1 и дальнее 2 находятся на разном расстоянии. С обычной плоскостью можно закрыть диафрагму, но тогда резкими станут и другие планы. Как сохранить только стену?',
  task:'Открой разрез слева направо. Сравни «Боковой» и «По стене». Первые две опоры сохраняют резкость. Третья точка выше ряда показывает, насколько хорошо согласованы разные этажи.',
  why:'Для вертикальной стены при ровной камере поверни объектив вокруг вертикальной оси. Это swing. Глубина фокуса начнёт меняться слева направо. Когда камера смотрит вниз, у стены появляется и вертикальная составляющая. Третья опора нужна, если одного бокового поворота мало. На настоящем фасаде карнизы и балконы выступают вперёд. Не пытайся любой ценой совместить их с плоской стеной.',
  math:'Начни с двух точек, разнесённых слева направо, и кнопки «Боковой». В этом режиме q(x,y) = q₁ + (q₂ − q₁)(x − x₁)/(x₂ − x₁), где q — обратная глубина. Укажи точку 3 на стене выше или ниже. Если измеренный радиус уже мал, оставь простое решение. Для уточнения нажми «По трём». Поворот фокуса не исправляет перспективу здания.'},
 {title:'Две опоры · почему переход резок лишь наполовину',scene:'crossing',choices:focusCases[2].labels,
  aim:'На перекрёстке в Токио нужно удержать в резкости обе ветви перехода. Опоры 1 и 2 принадлежат одной ветви. Третья находится справа на другой. Сколько ориентаций можно выбрать, сохранив первые две?',
  task:'Перейди от двух опор к трём. Радиусы 1 и 2 останутся нулевыми. Следи за третьей опорой и за стеклянным зданием справа. Открой этот вариант в редакторе и двигай ползунок в обе стороны.',
  why:'Представь дверь на двух петлях. Две точки задают ось, вокруг которой можно повернуть плоскость. Даже если обе точки идеально резкие, остальная поверхность может не попасть в фокус. Третья точка на второй ветви выбирает одну ориентацию из этого семейства. Высокое здание рядом с переходом проходит через другие глубины.',
  math:'Градиент линейной функции обратной глубины раскладывается вдоль отрезка 1–2 и поперёк него в координатах сенсора. Первая компонента определяется двумя опорами. При изменении второй обе сохраняют резкость. Если третья точка почти на этой прямой, мелкая ошибка карты приводит к большому повороту. Отнеси её в сторону.'},
 {title:'Выборочная резкость · две машины без фона',scene:'street',choices:focusCases[3].labels,
  aim:'Нужно удержать в резкости ближнюю и дальнюю машину, а окно на верхнем этаже оставить размытым. Третья точка здесь служит контрольным замером. Что произойдёт, если автоматически включить её в плоскость?',
  task:'Сравни «Вместе с окном» и «Отделить фон». Проверь по цифрам, что изменилось в точке 3. В редакторе включи «Изменения», затем переставь точку 3 на другую часть стены и повтори подбор.',
  why:'Опоры 1 и 2 фиксируют машины. Поворот вокруг них меняет дефокус окна. Такой приём полезен, если вывеска или яркая линия конкурирует с главным сюжетом. Оцени весь ряд между опорами. Совпадение двух точек не гарантирует резкость на кривой дороге. На близких к оси участках фон может остаться резким.',
  math:'На своём снимке выбери «2 точки», отметь обе машины. Нажми «+ Точка 3» и укажи фон. Кнопка «Оставить 1 и 2, размыть 3» ищет наименьшее изменение поперечного градиента от решения «По двум» на сетке с шагом 0,01. Цель — радиус от 4 px на 1000 при наклоне линзы до 15° и ограничении пятна максимум на 4% сетки. Это наши настройки. Доступный ход конкретного объектива может быть меньше.'},
 {title:'Что узнаёт глаз, когда город кажется игрушечным?',scene:'street',choices:focusCases[4].labels,
  aim:'Представь, что площадь воспроизвели на столе вместе с домами и машинами. Камеру приблизили во столько же раз, во сколько уменьшили город. Выбери «Макет». Что изменилось, если наклон объектива остался нулевым?',
  task:'Фокус на белой машине 1. Сравни «Макет» и «Город · наклон». Сначала смотри на дальнюю крышу 2, затем на окно 3 слева, на высоте машины. На увеличениях особенно хорошо видны переплёты. Попробуй угадать, какой снимок мог бы получиться при съёмке настоящей модели обычным объективом.',
  why:'Узнаваемые дома и машины подсказывают пропорции. Быстрая потеря резкости с глубиной напоминает съёмку вблизи. При тех же угловых размерах близкая сцена должна быть маленькой. Поэтому обычный объектив над макетом уже даёт характерный рисунок. На настоящей улице обратный наклон может его отчасти повторить. Наклон вдоль мостовой, наоборот, помогает сделать резкими и ближние, и дальние участки. В пейзаже зритель может вообще не заметить приём.',
  math:'По принципу Шаймпфлюга при наклоне продолжения плоскостей матрицы, тонкой линзы и резкого объекта пересекаются по одной прямой. Здесь линза повёрнута вокруг горизонтальной оси. Для точек 1 и 3 с одной высотой в кадре задана одна осевая глубина фокуса. Поэтому наклон почти не меняет размытие окна. Уменьшение всех дистанций увеличивает разность обратных глубин и для окна. Мы численно подбираем наклон для совпадения радиуса только на крыше. Масштаб 1∶5 выбран для сравнения. Это имитация дефокуса по оценочной карте с фиксированной проекцией, без пересъёмки, изменения поля зрения и восстановления уже утраченных деталей.'}
 ]
 let i=0,mode=0,view='',token=0,custom=[],selected=null,scene=null,plan=null
 const menu=$('lessonMenu'),canvas=$('studyImage')
 const order=[8,9,10,3,4,5,6,7,0,1,2,11,12,13,14,15]
 let tilt=0,timer,labScale=56
 for(const [id,size] of [['lifeSize',1],['modelSize',56]])$(id).onclick=()=>{
  clearTimeout(timer);labScale=size;if(view==='source')view='';update()
 }
 const slider=$('lensAngle')
 slider.min=-100;slider.max=300
 slider.oninput=()=>{
  token++;tilt=Number(slider.value)
  mode=[0,300,-100].indexOf(tilt)
  if(view==='source')view=''
  clearTimeout(timer)
  if(scene)showCamera(scene.m)
  ;[...$('studyChoices').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===mode)))
  timer=setTimeout(update,85)
 }
 function explain(text){$('cameraReason').textContent=text}
 function showCamera(m){
  const s={...defaults(),A:flatPlane([.5,.5]),scale:labScale}
  const t=cameraPlane(s,m,tilt)
  streetSection($('cameraModel'),t)
  press('lifeSize',labScale===1);press('modelSize',labScale===56)
  const deg=180/Math.PI,angle=labNum(t.alpha*deg,2)+'°'
  $('angleValue').textContent=angle
  slider.value=tilt;slider.style.setProperty('--pct',(tilt+100)/4+'%')
  const r=(x,y)=>labNum(t.radius(x,y),2)
  $('cameraRead').textContent='До B '+labNum(t.z0/1000,2)+' м. Поворот плоскости от матрицы '+labNum(Math.atan(t.k)*deg)+'°. Радиус на схеме в px / 1000 · A '+r(.64,.5)+' · B 0 · C '+r(1.22,.5)+' · лицо '+r(t.cs,.42)
  explain(labScale===1?
   'Дистанция выросла в 56 раз. При той же ориентации фокуса точки A, B и C укладываются в допуск резкости. Сравни радиусы в A и C с макетом. Поворот плоскости выбирает, где резкость максимальна. Сила размытия зависит ещё и от масштаба сцены относительно зрачка.':tilt===0?
   'Обычная оптика. Синяя матрица и жёлтая плоскость параллельны, хотя камера смотрит вниз на 30°. Именно так выглядит обычная съёмка макета с близкого расстояния. Для естественной миниатюры сначала попробуй нулевой наклон и короткую дистанцию.':
   tilt===300?
   'Прямой наклон. Плоскость легла на землю. A, B и C резки одновременно, верх фигуры вышел из фокуса. Так снимают фактуру мостовой, цветочное поле или стол с гравировкой. На реальном снимке ступени и неровности земли могут выйти из резкости.':
   tilt===-100?
   'Обратный наклон. Жёлтая линия вертикальна. Ноги и голова попали на одну плоскость, а улица быстро размывается в обе стороны. Это способ выделить ряд людей или вагон поперёк кадра. На снимке Праги посмотри, как изменились окна над центральным проходом.':
   'Промежуточный наклон. Смотри, как меняется разница между лицом и ботинками. Улица и вертикальная фигура требуют разных положений объектива. Выбирай по тому, что должно остаться читаемым.')
  return t
 }
 function showDiagram(){
  const rays=i===9
  $('studyMetric').textContent=(rays?rayDiagram:buildingDiagram)(canvas,mode)
  $('studyTip').textContent=rays?'Учебная схема · свет идёт слева направо':'Расчётная проекция · 24 мм · сенсор 36 × 24 мм'
  explain((rays?[
   'Три луча от одной надписи прошли через разные участки линзы и встретились в одной точке на матрице. Там она резкая.',
   'Верхняя надпись дальше по прямой. Её изображение сместилось вниз, но всё ещё попало на матрицу точно в фокус. Так снимают картины и документы, выставляя камеру параллельно оригиналу.',
   'Теперь изменилась осевая глубина. Синие точки разъехались, матрица перехватывает пучок до его схождения. Чтобы сделать надпись резкой, нужно увеличить расстояние от линзы до матрицы либо изменить оптическую силу системы.'
  ]:[
   'Матрица вертикальна, плоскость фокуса совпадает со стеной. Верх дома обрезан. Съёмка с более высокой позиции изменила бы точку зрения и перекрытия между объектами.',
   'Повернули весь корпус вверх и перенавелись на стену в центре кадра. Плоскость осталась параллельна сенсору, но пересекает стену. Верхний ряд окон сужается. Для подчёркивания высоты это может быть осознанным решением.',
   'Корпус снова ровно. Взяли верхнюю часть изображения с помощью сдвига. Видна крыша, ширина одинакова сверху и снизу. Для каталога архитектуры это часто удобнее. В редакторе «Сдвиг по глубине» означает перефокусировку и не моделирует такой shift.'
  ])[mode])
  $('studyBusy').textContent=''
 }
 for(const [n,index] of order.entries())menu.add(new Option((n+1)+' · '+chapters[index].title,n))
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
  clearTimeout(timer);token++;tilt=0;labScale=56
  n=(n+order.length)%order.length
  i=order[n];mode=0;custom=[];selected=null;view='';scene=plan=null
  current=null;slice.open=false;slice.hidden=i===0;probe=.5;axis.value=i===4?'x':'y';cut.value=i===4?'43':'50'
  menu.value=n
  if(i===12)axis.value='x'
  $('studyRadii').hidden=i<11
  $('scaleCrops').hidden=i!==15
  for(const a of document.querySelectorAll('.angleChapters a')){
   if(a.getAttribute('href')==='?guide='+(n+1))a.setAttribute('aria-current','page')
   else a.removeAttribute('aria-current')
  }
  history.replaceState(null,'','?guide='+(n+1))
  const c=chapters[i],diagram=i===9||i===10
  $('cameraLab').hidden=$('cameraNote').hidden=i!==8
  $('cameraReason').hidden=$('photoRef').hidden=i<8||i>=11
  $('cameraReason').textContent=''
  $('studySource').hidden=$('studyMask').hidden=$('studyOpen').hidden=diagram
  $('studyStage').parentElement.classList.toggle('diagram',diagram)
  canvas.setAttribute('aria-label',diagram?c.title:'Фотография для упражнения')
  slice.hidden=diagram||i===0
  $('studyMetric').textContent='';$('studyTip').textContent=''
  $('lessonCount').textContent=(n+1)+' / '+chapters.length
  for(const [id,key] of Object.entries({Title:'title',Aim:'aim',Do:'task',Why:'why',Math:'math'}))$('study'+id).textContent=c[key]
  $('studyAnswer').open=i===15;$('studyTheory').open=false
  $('studyOpen').href='?example='+c.scene
  $('studyOpen').textContent=i>=11?'Открыть эти опоры в редакторе ↗':'Открыть сцену в редакторе ↗'
  $('studyNext').textContent=n===order.length-1?'К началу':'Дальше →'
  $('studyPrev').disabled=!n
  $('studyChoices').replaceChildren()
  c.choices.forEach((label,k)=>{
   const b=document.createElement('button');b.textContent=label
   b.onclick=()=>{clearTimeout(timer);if(i===8)tilt=[0,300,-100][k];mode=k;if(view!=='mask'||i===7)view='';custom=[];update()}
   $('studyChoices').append(b)
  })
  canvas.style.cursor=[1,4].includes(i)?'crosshair':'default'
  window.scrollTo(0,0);update()
 }
 function update(){show().catch(e=>{$('studyBusy').textContent=e.message})}
 async function show(){
  const id=++token,c=chapters[i],name=lessons[c.scene][0]
  $('studyBusy').textContent='Расчёт…'
  if(i===9||i===10){
   ;[...$('studyChoices').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===mode)))
   showDiagram()
   return
  }
  const loaded=await load(name)
  if(token!==id)return
  scene=loaded
  const {pic,m}=loaded,{width:w,height:h}=pic
  const s={...defaults(),sat:0,contrast:0,scale:[32,26,32,24,22,32,23,19,56][i]}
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
  if(i===8){
   s.scale=labScale;const t=showCamera(m)
   s.A=t.A
   tip='Прага · симуляция с опорой в центре. Угол объектива '+labNum(t.alpha*180/Math.PI,2)+'°'
  }
  if(i>=11){
   const item=focusCases[i-11]
   Object.assign(s,caseOptics(item,mode))
   s.A=focusCasePlane(item,mode,m,s)
   pins=s.A.pins
   const photo=pivotReport(m,s,s.A)
   $('studyRadii').textContent='Радиусы · '+pins.map((pt,j)=>(j+1)+' → '+pivotFormat(photo.r(pt))).join('    ')+' px / 1000'
   tip=photo.valid?'Плоскость повёрнута на '+pivotFormat(photo.angle)+'° от матрицы.':'Геометрия приближённая'
   if(i===15)tip=['Город в натуральную величину. Фокус параллелен матрице.','Все дистанции уменьшены в 5 раз. Фокус по-прежнему параллелен матрице.','Подобран обратный наклон. Сравни окно 3 с макетом при том же размытии крыши.'][mode]
   $('studyOpen').href='?example='+item.scene+'&case='+item.id+'&variant='+mode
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
  if(i===15){
   for(const j of [1,2]){
    const crop=$('crop'+j),ctx=crop.getContext('2d')
    ctx.drawImage(canvas,pins[j][0]*w-38,pins[j][1]*h-19,76,38,0,0,crop.width,crop.height)
   }
  }
  if(i>=11&&i!==15&&!sourceView){
   g.save();g.setLineDash([7,5]);g.strokeStyle='#fffc';g.lineWidth=1.5;g.beginPath()
   g.moveTo(w*pins[0][0],h*pins[0][1]);g.lineTo(w*pins[1][0],h*pins[1][1]);g.stroke();g.restore()
  }
  if(!screen&&!zView&&!sourceView&&i!==6)pins.forEach((p,k)=>dot(p,i===8?'B':String(k+1),'#ffbd55'))
  let metric=screen?'Учебная полоса · радиус от 0 до 9 px / 1000':s.focal+' мм · ƒ/'+s.aperture+' · 1∶'+opt.K+' · наклон '+(opt.A.approx?'вне модели':labNum(opt.A.angle*(s.A.sy<0&&i===8?-1:1),i===8?2:1)+'°')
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
 $('studyNext').onclick=()=>chapter(order.indexOf(i)+1);$('studyPrev').onclick=()=>chapter(order.indexOf(i)-1)
 $('studyReset').onclick=()=>chapter(order.indexOf(i))
 for(const k of ['Source','Mask'])$('study'+k).onclick=()=>{
  if(i===7&&mode===1&&!view&&k==='Source')mode=2
  else view=view===k.toLowerCase()?'':k.toLowerCase()
  update()
 }
 const n=Number(new URL(location.href).searchParams.get('guide'))
 chapter(n>=1&&n<=chapters.length&&Number.isInteger(n)?n-1:0)
}
