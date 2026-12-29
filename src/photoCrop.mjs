import {shapeOf,frameColors} from './wallFrames.mjs';
export const effects=[
  ['normal','Оригинал','none'],
  ['warm','Тепло','sepia(.32) saturate(1.3)'],
  ['vivid','Яркий','saturate(1.65) contrast(1.08)'],
  ['soft','Мягкий','saturate(.8) contrast(.88) brightness(1.07)'],
  ['mono','Ч/б','grayscale(1) contrast(1.12)']
];
const bound=(n,a,b)=>Math.max(a,Math.min(b,n));
export function frameOf(value){
  const read=(k,fallback,min=0,max=1)=>Number.isFinite(value?.[k])?bound(value[k],min,max):fallback;
  return {x:read('x',.5),y:read('y',.5),zoom:read('zoom',1,1,4),
    shape:shapeOf(value?.shape).key,opacity:read('opacity',1),
    color:frameColors.find(([hex])=>hex===value?.color)?.[0]||frameColors[0][0],
    effect:effects.some(([key])=>key===value?.effect)?value.effect:'normal'};
}
export function photoVars(url,ratio,frame){
  const {x,y,zoom,effect,shape,color,opacity}=frameOf(frame);
  return {'--photo':url?'url("'+url+'")':undefined,'--cropX':x*100+'%','--cropY':y*100+'%',
    '--matMask':shapeOf(shape).mask,'--matColor':color,'--matOpacity':shape==='none'?0:opacity,
    '--wallZoom':zoom,'--wallRatio':ratio,'--wallEffect':effects.find(([key])=>key===effect)[2]};
}
// Like CSS background-position, x and y are fractions of the excess width/height.
// The image always covers the screen, including after a change of orientation.
export function extent(width,height,ratio,zoom){
  return {width:Math.max(width,height*ratio)*zoom,height:Math.max(height,width/ratio)*zoom};
}
export function cropAt(frame,width,height,ratio,from,to,scale){
  const zoom=bound(frame.zoom*scale,1,4);
  const before=extent(width,height,ratio,frame.zoom),after=extent(width,height,ratio,zoom);
  const axis=(fraction,size,a,b,u,v)=>b-size<.001 ? .5 : bound(((u+(a-size)*fraction)*b/a-v)/(b-size),0,1);
  return {...frame,zoom,x:axis(frame.x,width,before.width,after.width,from.x,to.x),
    y:axis(frame.y,height,before.height,after.height,from.y,to.y)};
}
export function fingers(points,box){
  const [a,b=a]=points;
  return {x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top,distance:Math.max(10,Math.hypot(a.x-b.x,a.y-b.y))};
}
