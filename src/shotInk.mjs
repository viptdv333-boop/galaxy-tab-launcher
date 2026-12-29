// Strokes and crops use original image pixels. Cropping never resamples the image.
export const empty={actions:[],future:[]};
export function history(state,command){
  const {actions,future}=state;
  if(command==='reset')return empty;
  if(command==='undo')return actions.length?{actions:actions.slice(0,-1),future:[...future,actions.at(-1)]}:state;
  if(command==='redo')return future.length?{actions:[...actions,future.at(-1)],future:future.slice(0,-1)}:state;
  return {actions:[...actions,command],future:[]};
}
export function frame(actions,width,height){
  return actions.findLast(a=>a.crop)?.crop||{x:0,y:0,w:width,h:height};
}
export function crop(box,r){
  const x=Math.min(box.w-1,Math.round(r.x*box.w)),y=Math.min(box.h-1,Math.round(r.y*box.h));
  const w=Math.max(1,Math.round((r.x+r.w)*box.w)-x),h=Math.max(1,Math.round((r.y+r.h)*box.h)-y);
  return {x:box.x+x,y:box.y+y,w:Math.min(box.w-x,w),h:Math.min(box.h-y,h)};
}
export function stroke(canvas,box,action,start=0){
  const ctx=canvas.getContext('2d'),{points,erase,color,weight}=action;
  ctx.globalCompositeOperation=erase?'destination-out':'source-over';
  ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.lineCap=ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(points[start].x-box.x,points[start].y-box.y);
  for(let i=start;i<points.length;i++)ctx.lineTo(points[i].x-box.x,points[i].y-box.y);
  ctx.stroke();
}
export function renderInk(c,img,actions){
  if(!c||!img?.naturalWidth)return;
  const box=frame(actions,img.naturalWidth,img.naturalHeight);
  c.width=box.w;c.height=box.h;
  Object.assign(img.style,{left:(-100*box.x/box.w)+'%',top:(-100*box.y/box.h)+'%',
    width:(100*img.naturalWidth/box.w)+'%',height:(100*img.naturalHeight/box.h)+'%'});
  for(const a of actions)if(!a.crop)stroke(c,box,a);
}
export function flatten(c,img,actions){
  const box=frame(actions,img.naturalWidth,img.naturalHeight);
  const result=document.createElement('canvas');
  result.width=box.w;result.height=box.h;
  try{
    const ctx=result.getContext('2d');
    ctx.drawImage(img,box.x,box.y,box.w,box.h,0,0,box.w,box.h);
    ctx.drawImage(c,0,0);
    return result.toDataURL();
  }finally{result.width=0}
}
