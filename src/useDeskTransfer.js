import {useEffect,useRef,useState} from 'react';
import {suppressRelease} from './usePanelSwipe';

// Chromium's native smooth scroll can take over a second across four
// desktops. Bound a deliberate page jump without changing free finger pans.
const slides=new WeakMap();
export function slideDesk(row,left){
  slides.get(row)?.();
  const from=row.scrollLeft,to=Math.max(0,Math.min(left,row.scrollWidth-row.clientWidth));
  if(Math.abs(to-from)<2||matchMedia('(prefers-reduced-motion: reduce)').matches){
    row.scrollTo({left:to,behavior:'instant'});return;
  }
  const snap=row.style.scrollSnapType,start=performance.now();
  const duration=Math.min(300,195+Math.abs(to-from)/Math.max(1,row.clientWidth)*35);
  let frame;
  const stop=()=>{
    cancelAnimationFrame(frame);
    slides.delete(row);
    row.style.scrollSnapType=snap;
    row.removeEventListener('pointerdown',stop,true);
    row.removeEventListener('wheel',stop,true);
    window.removeEventListener('resize',stop);
  };
  const step=now=>{
    if(!row.isConnected)return stop();
    const t=Math.min(1,Math.max(0,(now-start)/duration));
    row.scrollLeft=from+(to-from)*(1-(1-t)**3);
    if(t===1)stop();
    else frame=requestAnimationFrame(step);
  };
  slides.set(row,stop);
  row.style.scrollSnapType='none';
  row.scrollTo({left:from,behavior:'instant'});
  row.addEventListener('pointerdown',stop,true);
  row.addEventListener('wheel',stop,{capture:true,passive:true});
  window.addEventListener('resize',stop);
  frame=requestAnimationFrame(step);
}

// Keep the capture on the original emblem as the strip scrolls underneath.
// Only pointer-up can commit a move. Back, focus loss and touch cancellation
// invalidate this pointer sequence, including later moves from the same finger.
export function useDeskTransfer(track,assign,create){
  const [carried,carry]=useState(null);
  const ghost=useRef(),strip=useRef(),gesture=useRef();
  function finish(commit=false){
    const s=gesture.current;
    if(!s)return;
    gesture.current=null;s.ended=true;
    clearTimeout(s.timer);
    const row=track.current;
    s.highlight?.classList.remove('dropTarget');
    s.page?.classList.remove('dropTarget');
    carry(null);
    const dest=commit?s.dest:null;
    if(dest==null||dest===s.origin){
      if(s.previewed&&row)slideDesk(row,s.left);
      return;
    }
    if(dest==='new')create(s.member.id);
    else assign(s.member.id,Number(dest));
  }
  useEffect(()=>{
    const cancel=()=>finish();
    const another=e=>{if(gesture.current&&gesture.current.id!==e.pointerId)cancel()};
    window.addEventListener('blur',cancel);
    window.addEventListener('resize',cancel);
    window.addEventListener('pointerdown',another,true);
    return ()=>{
      window.removeEventListener('blur',cancel);
      window.removeEventListener('resize',cancel);
      window.removeEventListener('pointerdown',another,true);
      cancel();
    };
  },[]);
  function destination(s,x,y){
    const row=track.current;
    if(!row||x<0||x>=innerWidth||y<0||y>=innerHeight)return null;
    const rect=strip.current?.getBoundingClientRect();
    if(rect&&y>=rect.top&&y<=rect.bottom&&x>=rect.left&&x<=rect.right){
      for(const node of strip.current.children){
        const b=node.getBoundingClientRect();
        if(x>=b.left-3&&x<=b.right+3)return node.dataset.drop;
      }
      return null;
    }
    const node=document.elementFromPoint(x,y);
    const control=node?.closest('[data-transfer-to]');
    if(control)return control.dataset.transferTo;
    // A stationary finger must not skip another desktop when its neighbour
    // slides into place. Keep the chosen edge until the finger moves inward.
    if(s.anchor&&Math.hypot(x-s.anchor.x,y-s.anchor.y)<32)return s.dest;
    const page=node?.closest('[data-desk]');
    return page&&page.parentElement===row?page.dataset.desk:null;
  }
  function aim(s,x,y){
    const dest=destination(s,x,y);
    if(s.dest===dest){
      if(s.dest!=null&&s.dest!==s.origin)strip.current?.querySelector('[data-drop="'+dest+'"]')?.classList.add('over');
      return;
    }
    clearTimeout(s.timer);
    s.highlight?.classList.remove('dropTarget');
    s.page?.classList.remove('dropTarget');
    s.anchor=null;s.dest=dest;
    const row=track.current;
    const valid=dest!=null&&dest!==s.origin;
    s.page=valid&&dest!=='new'?row.querySelector('[data-desk="'+dest+'"]'):null;
    s.highlight=valid?row.parentElement.querySelector('[data-transfer-to="'+dest+'"]'):null;
    s.page?.classList.add('dropTarget');
    s.highlight?.classList.add('dropTarget');
    for(const node of strip.current?.children||[])node.classList.toggle('over',valid&&node.dataset.drop===dest);
    if(!s.page)return;
    s.timer=setTimeout(()=>{
      if(s.ended||!s.page.isConnected)return;
      const left=s.page.offsetLeft-row.clientWidth*.08;
      if(Math.abs(left-row.scrollLeft)<3)return;
      s.previewed=true;
      s.anchor={x:s.x,y:s.y};
      slideDesk(row,left);
    },380);
  }
  function transfer(s,e,phase){
    if(s.ended)return;
    if(!s.lift){
      if(phase||gesture.current||!track.current)return;
      suppressRelease();
      s.lift=true;
      s.origin=e.currentTarget.closest('[data-desk]').dataset.desk;
      s.left=track.current.scrollLeft;
      gesture.current=s;
      carry({item:s.member,x:e.clientX,y:e.clientY});
    }
    if(gesture.current!==s)return;
    if(phase==='cancel'){finish();return;}
    s.x=e.clientX;s.y=e.clientY;
    if(ghost.current){
      ghost.current.style.setProperty('--dragX',s.x+'px');ghost.current.style.setProperty('--dragY',s.y+'px');
    }
    aim(s,s.x,s.y);
    if(phase==='drop')finish(true);
  }
  return {carried,ghost,strip,transfer,cancelTransfer:()=>finish()};
}
