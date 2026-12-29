import React,{useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {holdDelay} from './touchTiming.mjs';
import {suppressRelease} from './usePanelSwipe';
import './quick-drag.css';

// Touch scrolls vertically until a hold lifts a tile. The selected grid and
// the library share one pointer capture, even when a scroll moves the source.
export function useQuickDrag(order,limit,commit,active=true){
  const contact=useRef(),[drag,setDrag]=useState(null);
  const reset=()=>{
    const s=contact.current;
    if(!s)return;
    contact.current=null;
    clearTimeout(s.timer);cancelAnimationFrame(s.frame);
    setDrag(null);
  };
  useLayoutEffect(()=>{
    if(!active)return;
    window.addEventListener('blur',reset);
    return ()=>{window.removeEventListener('blur',reset);reset()};
  },[active]);
  const hit=s=>{
    const el=document.elementFromPoint(s.x,s.y);
    if(!el||!s.host.contains(el))return null;
    const slot=el.closest('[data-quick-slot]');
    if(slot)return slot.dataset.quickSlot;
    if(s.installed&&order.length>1&&el.closest('[data-return-tools]'))return 'remove';
    if(!s.installed&&order.length<limit&&el.closest('[data-quick-grid]'))return 'end';
    return null;
  };
  const render=s=>{
    if(contact.current!==s)return;
    cancelAnimationFrame(s.frame);
    const r=s.host.getBoundingClientRect();
    const top=s.host.querySelector('header')?.getBoundingClientRect().bottom??r.top;
    const now=performance.now();
    const dt=Math.min(40,now-(s.last??now-16));
    s.last=now;
    const edge=s.y<top+44?Math.max(-1,(s.y-top-44)/44):Math.min(1,Math.max(0,(s.y-r.bottom+44)/44));
    if(s.moved&&edge&&s.x>=r.left&&s.x<=r.right&&s.y>=r.top-12&&s.y<=r.bottom+12){
      const old=s.host.scrollTop;
      s.host.scrollTop+=Math.sign(edge)*Math.ceil(Math.abs(edge)*dt*.95);
      if(old!==s.host.scrollTop)s.frame=requestAnimationFrame(()=>render(s));
    }
    setDrag({key:s.key,to:hit(s),x:s.x,y:s.y,installed:s.installed});
  };
  const drop=(s,to)=>{
    if(!to||to===s.key)return;
    if(to==='remove'){if(s.installed&&order.length>1)commit(order.filter(k=>k!==s.key));return}
    const index=to==='end'?order.length:order.indexOf(to);
    if(index<0)return;
    const next=order.filter(k=>k!==s.key);
    next.splice(index,next.length===limit?1:0,s.key);
    if(next.length<=limit)commit(next);
  };
  const bind=(key,tap)=>({
    onContextMenu:e=>e.preventDefault(),
    onPointerDown:e=>{
      if(!active||e.button!==0||e.isPrimary===false||contact.current)return;
      const host=e.currentTarget.closest('.quickSub');
      if(!host)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const s=contact.current={key,host,installed:order.includes(key),id:e.pointerId,top:host.scrollTop,
        x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY};
      s.timer=setTimeout(()=>{if(contact.current===s){s.lifted=true;render(s)}},holdDelay());
    },
    onPointerMove:e=>{
      const s=contact.current;
      if(!s||e.pointerId!==s.id)return;
      const dx=e.clientX-s.x0,dy=e.clientY-s.y0;
      s.x=e.clientX;s.y=e.clientY;
      if(!s.moved){
        if(Math.hypot(dx,dy)<10)return;
        clearTimeout(s.timer);s.moved=true;
        s.scroll=e.pointerType==='touch'&&!s.lifted&&(!s.installed||Math.abs(dy)>Math.abs(dx));
      }
      if(s.scroll)s.host.scrollTop=s.top-dy;
      else render(s);
    },
    onPointerUp:e=>{
      const s=contact.current;
      if(!s||e.pointerId!==s.id)return;
      s.x=e.clientX;s.y=e.clientY;
      const to=hit(s);
      reset();
      if(s.moved||s.lifted||e.pointerType==='touch'){
        e.preventDefault();suppressRelease();
        if(s.moved&&!s.scroll)drop(s,to);
        if(!s.moved&&!s.lifted&&Math.hypot(s.x-s.x0,s.y-s.y0)<10)tap();
      }
    },
    onPointerCancel:reset,onLostPointerCapture:reset,onClick:tap
  });
  return {drag,bind};
}

export function FloatingQuick({drag,tools}){
  const Glyph=drag&&tools.find(t=>t[0]===drag.key)?.[2];
  return Glyph&&createPortal(<div className="floatingTool" aria-hidden="true"
    style={{left:drag.x,top:drag.y}}><Glyph/></div>,document.body);
}
