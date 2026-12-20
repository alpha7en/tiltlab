// OPPO camera tail. Only the rear format with a matching unblurred JPEG is used.
function directory(a) {
  if (a.length<16) return null;
  const view=new DataView(a.buffer,a.byteOffset,a.byteLength);
  const n=view.getUint32(a.length-4,true);
  if(n<10||n>a.length||n>1048576) return null;
  let end=a.length-5;
  while(end>a.length-22 && a[end]) end--;
  if(a[end]!==0 || !/^[\w.-]{3,16}$/.test(new TextDecoder().decode(a.subarray(end+1,-4))))return null;
  const p=a.length-n;
  const rows=JSON.parse(new TextDecoder().decode(a.subarray(p,end)));
  if(!Array.isArray(rows)||rows.length>2048)throw Error('Повреждён список блоков');
  const parts=Object.create(null), spans=[];
  for(const {name,offset:o,length:s} of rows){
    if(typeof name!=='string'||!/^[\w.-]{1,128}$/.test(name)||name in parts||
        !Number.isInteger(o)||!Number.isInteger(s)||s<0||s>o||o>p)throw Error('Неверные границы блока');
    parts[name]=a.subarray(p-o,p-o+s);
    if(s)spans.push([p-o,p-o+s]);
  }
  spans.sort((a,b)=>a[0]-b[0]);
  for(let i=1;i<spans.length;i++)if(spans[i][0]<spans[i-1][1])throw Error('Блоки пересекаются');
  return parts;
}
function jpegMeta(j){
  if(j[0]!==255||j[1]!==216)throw Error('Нет подходящего JPEG');
  const v=new DataView(j.buffer,j.byteOffset,j.length);
  let w,h,ori=1;
  for(let i=2;i+4<j.length&&j[i]===255;){
    const code=j[i+1],len=v.getUint16(i+2);
    if(code===218||code===217||len<2||i+2+len>j.length)break;
    if(code>=192&&code<=195){ h=v.getUint16(i+5);w=v.getUint16(i+7); }
    if(code===225 && len>=16 && v.getUint32(i+4)===0x45786966){
      const t=i+10,little=v.getUint16(t)===0x4949;
      const off=t+v.getUint32(t+4,little);
      if(off+2<i+2+len){
        const n=v.getUint16(off,little);
        for(let k=0;k<n;k++){
          const p=off+2+12*k;
          if(p+12>i+2+len)break;
          if(v.getUint16(p,little)===274)ori=v.getUint16(p+8,little);
        }
      }
    }
    i+=2+len;
  }
  if(!w||!h||w*h>65000000||ori<1||ori>8)throw Error('Неизвестная геометрия JPEG');
  return {w,h,ori};
}
function orient(a,w,h,ori) {
  const b=new Uint8Array(w*h),W=ori>=5?h:w;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let u=ori>=5?y:x,v=ori>=5?x:y;
    if([2,3,6,7].includes(ori))u=W-1-u;
    if([3,4,7,8].includes(ori))v=(ori>=5?w:h)-1-v;
    b[v*W+u]=a[y*w+x];
  }
  return {data:b,w:W,h:ori>=5?w:h};
}
function zstdOne(a){
  // Bound window, declared size and payload. Reject concatenated or incomplete frames.
  const dv=new DataView(a.buffer,a.byteOffset,a.length);
  if(a.length<8||dv.getUint32(0,true)!==0xfd2fb528) throw Error('Другой формат сжатия');
  const f=a[4],one=f&32,bytes=(f>>6)?1<<(f>>6):(one?1:0);
  if(!bytes||bytes>4||(f&11)||(!one && (a[5]>>3)>15))throw Error('Неизвестное окно Zstd');
  let i=one?5:6;
  const n=bytes===4?dv.getUint32(i,true):bytes===2?256+dv.getUint16(i,true):a[i];
  if(n>48*1024*1024||n<768)throw Error('Размер глубины вне лимита');
  i+=bytes;
  for(let last=0;!last;){
    if(i+3>a.length)throw Error('Обрыв блока Zstd');
    const b=a[i]|(a[i+1]<<8)|(a[i+2]<<16);
    last=b&1;i+=3+((b&6)===2?1:b>>>3);
  }
  if(i+((f&4)?4:0)!==a.length)throw Error('Ошибка длины Zstd');
  const result=decompress(a);
  if(result.length!==n)throw Error('Неполная карта');
  return result;
}
function readPortrait(a){
  const blocks=directory(a);
  if(!blocks||!blocks['rear.depth'])return null;
  const jpg=blocks['src.image'];
  if(!jpg)throw Error('Карта без исходного JPEG');
  const m=jpegMeta(jpg);
  const raw=zstdOne(blocks['rear.depth']),v=new DataView(raw.buffer,raw.byteOffset,raw.length);
  const w=v.getUint32(0,true),h=v.getUint32(4,true),e=raw[50],n=w*h;
  if(!w||!h||n>8000000||w>8192||h>8192||768+n>raw.length||
     Math.abs(m.w*h/(m.h*w)-1)>.002)throw Error('Размер карты не совпал с фото');
  // X9s Pro JPEG, 5 measured files. Rank rises with distance. It is
  // uncalibrated, so only allow this fallback for the observed layout.
  const pair=824+7*n+n/4;
  const ordinal=e===0&&v.getUint32(46,true)===0&&v.getUint32(8,true)===3&&
    [5,6].includes(v.getUint32(24,true))&&[1020,1024].includes(w)&&h===768&&
    raw.length===pair+8+3*n&&m.w===w*4&&m.h===h*4&&
    new TextDecoder().decode(blocks['capture.mode']||new Uint8Array()).replace(/\x00+$/,'')==='portrait'&&
    ((v.getUint32(pair,true)===w&&v.getUint32(pair+4,true)===h)||
     (v.getUint32(pair,true)===h&&v.getUint32(pair+4,true)===w));
  if(!ordinal&&(![1,2].includes(e)||v.getUint16(46,true)>=v.getUint16(48,true)))throw Error('Непроверенная шкала глубины');
  const map=orient(raw.subarray(768,768+n),w,h,m.ori);
  const bins=new Uint32Array(256);
  for(const k of map.data)bins[k]++;
  map.levels=bins.filter(Boolean).length;
  if(map.levels<2)throw Error('Однородная карта глубины');
  map.exp=ordinal?1:e;map.native=true;map.ordinal=ordinal;
  const cfg=blocks['rear.depth.config'];
  if(ordinal&&cfg?.length>=300){
    const dv=new DataView(cfg.buffer,cfg.byteOffset,cfg.length);
    let x=(dv.getInt32(12,true)+.5)/m.w,y=(dv.getInt32(16,true)+.5)/m.h;
    if(dv.getFloat32(0,true)===4&&x>0&&x<1&&y>0&&y<1){
      if(m.ori>=5)[x,y]=[y,x];
      if([2,3,6,7].includes(m.ori))x=1-x;
      if([3,4,7,8].includes(m.ori))y=1-y;
      map.focus=[x,y];
    }
  }
  return {jpg:jpg.slice(),map,meta:m,pair:getPair(raw,w,h,m.ori,ordinal)};
}
