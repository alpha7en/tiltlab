// All positions are fractions of the full photo. The image is transformed
// only for display. Draw handles in screen units to keep hit targets stable.
const view={scale:1,x:0,y:0,pan:false}
const bound=(v,min=0,max=1)=>Math.min(max,Math.max(min,v))
function windowAt(scale,anchor,target){
 const k=bound(scale,1,8)
 return {scale:k,x:bound(target[0]-k*anchor[0],1-k,0),y:bound(target[1]-k*anchor[1],1-k,0)}
}
function imagePoint([x,y],v=view){
 return [bound((x-v.x)/v.scale),bound((y-v.y)/v.scale)]
}
function framePoint(e,r=$('frame').getBoundingClientRect()){
 return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]
}
function screenPoint([x,y],v=view){return [x*v.scale+v.x,y*v.scale+v.y]}
function setWindow(k,anchor=[.5,.5],target=[.5,.5]){
 Object.assign(view,windowAt(k,anchor,target))
 if(view.scale===1)view.pan=false
 const c=$('screen')
 c.style.transformOrigin='0 0'
 c.style.transform=view.scale===1?'none':'translate('+view.x*100+'%,'+view.y*100+'%) scale('+view.scale+')'
 $('zoomStep').textContent=Number(view.scale.toFixed(1)).toLocaleString('ru')+'×'
 $('zoomHome').hidden=$('panMode').hidden=view.scale===1
 $('frame').classList.toggle('panning',view.pan)
 press('panMode',view.pan);press('zoom',view.scale>1)
 if(img){overlay();const hint=intentText();if($('intent').textContent!==hint){$('intent').textContent=hint;c.setAttribute('aria-label',hint)}}
}
function zoomAround(k,target=[.5,.5]){setWindow(k,imagePoint(target),target)}
