// Interactive WebGL2 gather approximation. Settled previews and exports use
// the same linear-light CPU splat, including near-to-far compositing.
let gpu=null;
function gpuPreview(pic,m,s){
 if(gpu===false)return false;
 try{
  if(!gpu){
   const cn=document.createElement('canvas'),gl=cn.getContext('webgl2',{alpha:false,antialias:false});
   if(!gl)throw Error('WebGL2');
   const pr=gl.createProgram();
   function compile(type,code){
    let sh=gl.createShader(type);gl.shaderSource(sh,code);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(pr,sh)
   }
   compile(gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv;
    void main(){
     vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
     uv=vec2(p.x,1.-p.y);gl_Position=vec4(2.*p-1.,0.,1.);
    }`);
   compile(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D photo,depthTex;
    uniform vec3 A,B,col;
    uniform vec2 radius,ratio;
    uniform float dual,edge,gain,power,protectZ,shape;
    out vec4 frag;
    void main(){
     float z=texture(depthTex,uv).r;
     float d=z-dot(A,vec3(1.,uv)),e=z-dot(B,vec3(1.,uv));
     if(dual>.5&&abs(e)<abs(d))d=e;
     float r=pow(clamp((abs(d)-edge)*gain,0.,1.),power)*(d>0.?ratio.x:ratio.y);
     vec3 sum=vec3(0.);float total=0.;
     for(int i=0;i<36;i++){
      float t=float(i)*2.399963,dist=sqrt(float(i)/36.);
      vec2 ray=dist*vec2(cos(t),sin(t));
      if(shape>1.5)ray=vec2(float(i%6),floor(float(i)/6.))*.4-1.;
      else if(shape>.5)ray*=.8660254/cos(mod(t,1.04719755)-.5235988);
      vec2 pt=uv+radius*r*ray;
      float v=texture(depthTex,pt).r;
      float q=1.-protectZ*smoothstep(.02,.15,abs(v-z));
      vec3 rgb=texture(photo,pt).rgb;sum+=rgb*rgb*q;total+=q;
     }
     vec3 rgb=sqrt(sum/max(.001,total));
     rgb=mix(vec3(dot(rgb,vec3(.2126,.7152,.0722))),rgb,col.x);
     frag=vec4((rgb-.5)*col.y+.5+vec3(col.z,0.,-col.z),1.);
    }`);
   gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
   gl.useProgram(pr);gpu={cn,gl,pr,tex:[gl.createTexture(),gl.createTexture()]}
  }
  const {cn,gl,pr,tex}=gpu,loc=k=>gl.getUniformLocation(pr,k),w=pic.width,h=pic.height;
  if(gl.isContextLost())throw Error('WebGL');
  if(cn.width!==w||cn.height!==h){cn.width=w;cn.height=h}
  gl.viewport(0,0,w,h);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  for(let i=0;i<=1;i++){
   const im=i?m:pic,key=i?'map':'photo';
   if(gpu[key]===im)continue;
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex[i]);
   for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
   for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
   gl.texImage2D(gl.TEXTURE_2D,0,i?gl.R8:gl.RGBA,i?m.w:w,i?m.h:h,0,i?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,im.data);
   gl.uniform1i(loc(i?'depthTex':'photo'),i);gpu[key]=im
  }
  for(let k of ['A','B'])gl.uniform3f(loc(k),...plane(s[k],m));
  gl.uniform3f(loc('col'),1+s.sat*.01,1+s.contrast*.01,s.warm*.42/255);
  let r=radiusFor(w,h,s);gl.uniform2f(loc('radius'),r/w,r/h);gl.uniform2f(loc('ratio'),s.near*.01,s.far*.01);
  for(let [k,v] of Object.entries({dual:+s.dual,edge:s.width*.01,gain:280/s.aperture/s.fade,power:s.curve*.01,protectZ:s.occlusion*.01,shape:['disk','hex','square'].indexOf(s.iris)}))gl.uniform1f(loc(k),v);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(gl.getError()!==gl.NO_ERROR)throw Error('GPU preview');
  const out=$('screen');out.width=w;out.height=h;out.getContext('2d').drawImage(cn,0,0);return true
 }catch(e){gpu=false;return false}
}
