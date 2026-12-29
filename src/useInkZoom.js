import {useLayoutEffect,useRef,useState} from 'react';

const identity={scale:1,x:0,y:0};
function midpoint(points){
  const [a,b]=points.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y))};
}
const bound=(n,max)=>Math.max(-max,Math.min(max,n));

// Keep the image point between the fingers fixed and leave ink in original pixels.
export function useInkZoom(enabled,frame,cancelStroke){
  const surface=useRef(),image=useRef(),pose=useRef(identity),touches=useRef(new Map()),pinch=useRef();
  const cancel=useRef(cancelStroke);
  cancel.current=cancelStroke;
  const [magnified,indicate]=useState(false);
  function apply(next){
    pose.current=next;
    image.current.style.transform='translate3d('+next.x+'px,'+next.y+'px,0) scale('+next.scale+')';
    indicate(next.scale>1);
  }
  function reset(){
    pinch.current=null;touches.current.clear();
    if(image.current)apply(identity);
  }
  useLayoutEffect(()=>{
    if(!enabled)return;
    reset();
    const interrupt=()=>{cancel.current();reset()};
    window.addEventListener('resize',interrupt);
    window.addEventListener('blur',interrupt);
    return ()=>{window.removeEventListener('resize',interrupt);window.removeEventListener('blur',interrupt)};
  },[enabled,frame]);
  const start=e=>{
    if(e.pointerType!=='touch')return;
    const pts=touches.current;
    if(e.isPrimary)pts.clear();
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(e.target.tagName!=='CANVAS')e.currentTarget.setPointerCapture(e.pointerId);
    if(pts.size===1)return;
    e.stopPropagation();
    cancelStroke();
    if(pts.size!==2){pinch.current=null;return}
    const b=surface.current.getBoundingClientRect(),r=image.current.getBoundingClientRect();
    const {x,y,d}=midpoint(pts),p=pose.current;
    const cx=b.x+b.width/2,cy=b.y+b.height/2;
    pinch.current={cx,cy,dx:x-cx-p.x,dy:y-cy-p.y,d,scale:p.scale,
      w:r.width/p.scale,h:r.height/p.scale,vw:b.width,vh:b.height};
  };
  const move=e=>{
    const pts=touches.current,g=pinch.current;
    if(!g||!pts.has(e.pointerId))return;
    e.stopPropagation();
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const m=midpoint(pts),limit=Math.min(80,Math.max(8,g.vw/g.w*2,g.vh/g.h*2));
    const scale=Math.max(1,Math.min(limit,g.scale*m.d/g.d));
    apply({scale,x:bound(m.x-g.cx-g.dx*scale/g.scale,Math.max(0,(g.w*scale-g.vw)/2)),
      y:bound(m.y-g.cy-g.dy*scale/g.scale,Math.max(0,(g.h*scale-g.vh)/2))});
  };
  const end=e=>{
    if(touches.current.delete(e.pointerId))pinch.current=null;
  };
  return {image,magnified,reset,bind:{ref:surface,onPointerDownCapture:start,onPointerMoveCapture:move,
    onPointerUpCapture:end,onPointerCancelCapture:end,onLostPointerCaptureCapture:end}};
}
