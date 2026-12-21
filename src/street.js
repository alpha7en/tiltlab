// Controlled street, in metres. A ray is parameterised by axial depth t.
// A displaced lens sample goes through the same point at t=D. Surface
// visibility is evaluated for every ray, including newly exposed background.
function streetStudy(key,value,w=576,samples=32){
 const h=Math.round(w*.6),height=key==='height'?value:18,D=Math.hypot(height,34)
 const cs=34/D,sn=height/D,f=40,K=32,N=2.8
 const sensor=f/(1-f*K/(1000*D)),pitch=36/sensor/w,aperture=f*K/(2000*N)
 const horizon=.5-(height/34)/(h*pitch)
 const penumbra=key==='sun'?Math.tan(value*Math.PI/360):0
 const source=new Uint8ClampedArray(w*h*4),depth=new Uint8Array(w*h)
 const pixels=w*h,acc=new Float32Array(pixels*3)
 const cube=(x,z,a,b,y,t,color)=>({left:x-a,right:x+a,near:z-b,far:z+b,y,t,color})
 const objects=[],shadows=[]
 const colours=[0xd75138,0x377a9c,0xe8b837,0xeee9d6,0x66998c]
 for(let j=0;j<7;j++){
  const x=j%2?-2:2,z=[13,23,31,39,46,57,67][j],c=colours[j%5]
  objects.push(cube(x,z,.94,2,0,.87,c),cube(x,z,.8,1.22,.87,1.53,0x294553),cube(x,z,.81,1.12,1.53,1.61,c))
  shadows.push(cube(x,z,.94,2,0,1.61,0))
  for(const side of [-1,1])objects.push(cube(x+side*.61,z-2,.16,.02,.42,.63,0xffefc2))
 }
 for(let j=0;j<10;j++){
  const x=j%2?6.7:-6.7,z=11+j*6.1
  objects.push(cube(x,z,.15,.15,0,3,0x67432e),cube(x,z,1.1,1.1,1.9,4.4,0x457b58),cube(x,z,.82,.82,4.4,5.2,0x739548))
  shadows.push(cube(x,z,1.1,1.1,1.9,4.7,0))
 }
 // A near pole cuts across the background and tests foreground visibility.
 objects.push(cube(-3.8,16,.085,.085,0,7,0x314158),cube(-3.4,16,.48,.13,6.82,7,0x405065),cube(-3.08,16,.2,.14,6.73,6.82,0xfff7c3))
 const frac=x=>x-Math.floor(x)
 const indexed=key==='reference'&&value===0
 const n=indexed?1:samples
 const zNear=1/8,zFar=1/1000
 // Only test boxes whose conservative projection includes this pixel.
 const bins=Array.from({length:Math.ceil(w/16)*Math.ceil(h/16)},()=>[])
 const stride=Math.ceil(w/16)
 for(const o of objects){
  let xmin=w,xmax=0,ymin=h,ymax=0
  for(const x of [o.left,o.right])for(const y of [o.y,o.t])for(const z of [o.near,o.far]){
   const t=z*cs+(height-y)*sn
   const dx=x/(t*pitch)+w/2,dy=h/2-((y-height)*cs+z*sn)/(t*pitch)
   const pad=2+aperture*Math.abs(1/t-1/D)/pitch
   xmin=Math.min(xmin,dx-pad);xmax=Math.max(xmax,dx+pad)
   ymin=Math.min(ymin,dy-pad);ymax=Math.max(ymax,dy+pad)
  }
  for(let y=Math.max(0,Math.floor(ymin/16));y<=Math.min(Math.ceil(h/16)-1,Math.floor(ymax/16));y++)
   for(let x=Math.max(0,Math.floor(xmin/16));x<=Math.min(stride-1,Math.floor(xmax/16));x++)bins[x+y*stride].push(o)
 }
 const walls=[0xd7a983,0xf1d6a5,0xd09a83,0x93aeb3,0xe5c485]
 for(let l=0;l<n;l++){
  const phi=2.399963229728653*l,r=indexed?0:aperture*Math.sqrt((l+.5)/n)
  const lx=Math.cos(phi)*r,ly=Math.sin(phi)*r,oy=height+ly*cs,oz=ly*sn
  const sun=1.14+penumbra*Math.sqrt((l+.5)/n)*Math.cos(5.534*l)
  const sideLight=.47+penumbra*Math.sqrt((l+.5)/n)*Math.sin(5.534*l)
  for(let j=0;j<h;j++){
   const up=(h/2-j-.5)*pitch-ly/D,dy=up*cs-sn,dz=cs+up*sn
   const ground=dy<0?-oy/dy:Infinity,roof=dy<0?(12-oy)/dy:Infinity
   for(let i=0;i<w;i++){
    const k=i+j*w,dx=(i+.5-w/2)*pitch-lx/D
    let t=1000,c=0xb9d6e0,power=1
    const wall=(dx<0?-9-lx:9-lx)/dx
    if(ground<t&&ground<wall){
     t=ground
     const x=lx+t*dx,z=oz+t*dz,a=Math.abs(x)
     c=a>5.1?0xbbb5a9:0x656a70
     if(a>5&&a<5.18||a<.085&&frac(z/5)<.52||a<4.8&&Math.abs(z-34)<1.7&&frac((x+6)/.95)<.51)c=0xf7efdc
     if(a>5.2&&(frac(z/1.4)<.025||frac(a/1.4)<.025))power=.87
     if(x>9-12*sideLight)power*=.53
     for(const o of shadows){
      if(z<o.near||z>o.far+o.t*sun)continue
      if(Math.max(o.y,(o.left-x)/sideLight,(z-o.far)/sun)<Math.min(o.t,(o.right-x)/sideLight,(z-o.near)/sun)){power*=.43;break}
     }
    }else if(wall<t&&oy+wall*dy<=12){
     t=wall
     const z=oz+t*dz,y=oy+t*dy
     c=walls[Math.abs(Math.floor(z/8))%walls.length]
     const a=frac(z/2),b=frac(y/3)
     if(b<.06||a<.04)c=0xe9dec8
     else if(a>.17&&a<.83&&b>.22&&b<.81)c=Math.abs(a-.5)<.026||b>.74?0xefdebd:0x344c62
     power=dx>0?.62:.93
    }else if(roof>0&&roof<t&&Math.abs(lx+roof*dx)>=9){
     t=roof;c=0xb95538;power=frac((oz+roof*dz)/.85)<.1?.8:1
    }
    for(const o of bins[(i>>4)+stride*(j>>4)]){
     const a=(o.left-lx)/dx,b=(o.right-lx)/dx,u=(o.y-oy)/dy,v=(o.t-oy)/dy,z=(o.near-oz)/dz
     const tx=Math.min(a,b),ty=Math.min(u,v),d=Math.max(tx,ty,z)
     if(d<=0||d>=t||d>Math.min(Math.max(a,b),Math.max(u,v),(o.far-oz)/dz))continue
     t=d;c=o.color;power=d===ty?1.08:d===tx?.62:.78
    }
    const fog=.16*Math.min(1,t/140)
    for(let q=0;q<3;q++){
     const v=power*linear[(c>>(16-8*q))&255]*(1-fog)+fog*(.64+.08*q)
     acc[k*3+q]+=v/n
    }
    if(indexed)depth[k]=Math.round(255*Math.min(1,Math.max(0,(1/t-zFar)/(zNear-zFar))))
   }
  }
 }
 for(let k=0;k<pixels;k++){
  for(let q=0;q<3;q++)source[4*k+q]=encode(acc[3*k+q])
  source[4*k+3]=255
 }
 let out=source
 if(indexed){
  const m={w,h,data:depth},pos=[.5,.5]
  const A={pos,sx:0,sy:0,shift:100*((1/D-zFar)/(zNear-zFar)-median(m,...pos))}
  out=render(source,w,h,m,{depth:true,A,B:A,mini:true,front:8,rear:1000,scale:K,focal:f,aperture:N,iris:'disk',occlusion:100,reveal:0,warm:0,contrast:0,sat:0})
 }
 return {out,w,h,horizon,height,depression:Math.atan2(height,34)*180/Math.PI,D}
}
