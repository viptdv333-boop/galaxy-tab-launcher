import {useEffect,useRef} from 'react';
import {zoneAt,overCancel} from './dropZone.mjs';
import {holdDelay} from './touchTiming.mjs';
import {suppressRelease} from './usePanelSwipe';

// In a scrolling sheet a hold gives the pointer to window placement.
// Once the sheet recedes, its old bounds must not intercept a centre drop.
export function useEdgeLift({enabled,canSplit,splitAxis,left,lift,launch,extract}){
  const finger=useRef();
  function stop(){
    const f=finger.current;
    if(!f)return;
    clearTimeout(f.timer);finger.current=null;
    if(f.held||f.moved)lift(null);
  }
  useEffect(()=>{
    if(!enabled)return;
    const guard=e=>{
      const f=finger.current;
      if(!f)return;
      if(e.touches.length!==1){stop();return}
      if((f.held||f.moved)&&e.cancelable)e.preventDefault();
    };
    const back=e=>{
      if(!finger.current)return;
      e.preventDefault();e.stopImmediatePropagation();stop();
    };
    window.addEventListener('touchstart',guard,{passive:true});
    window.addEventListener('touchmove',guard,{passive:false});
    window.addEventListener('shade-back',back,true);
    window.addEventListener('blur',stop);
    return ()=>{
      window.removeEventListener('touchstart',guard);
      window.removeEventListener('touchmove',guard);
      window.removeEventListener('shade-back',back,true);
      window.removeEventListener('blur',stop);
      stop();
    };
  },[enabled]);

  function begin(e,a){
    if(e.isPrimary===false||e.button!==0||finger.current)return;
    const node=e.currentTarget;
    node.setPointerCapture(e.pointerId);
    const f=finger.current={id:e.pointerId,a,x:e.clientX,y:e.clientY,
      sheet:node.closest('.edgeSheet').getBoundingClientRect(),
      rail:node.closest('.edgeLayer').querySelector('.edgeRail').getBoundingClientRect()};
    f.timer=setTimeout(()=>{
      if(f!==finger.current)return;
      f.held=true;suppressRelease();
      lift({item:a,x:f.x,y:f.y,zone:'cancel',sort:true});
    },holdDelay());
  }
  function target(f,x,y){
    // Folder members can be extracted onto the visible rail. Leave the
    // outer edge available for the split on that side, even in portrait.
    const atRail=extract&&(left?x>36&&x<=f.rail.right+6:x<innerWidth-36&&x>=f.rail.left-6)
      &&y>=f.rail.top&&y<=f.rail.bottom;
    const cancel=overCancel(x,y,innerWidth,innerHeight);
    if(atRail&&!cancel)
      return {extract:true,sort:true,zone:'cancel'};
    const box=f.sheet;
    if(canSplit&&!f.a.missing&&(f.held||x<box.left||x>box.right||y<box.top||y>box.bottom))
      f.placing=true;
    return {sort:!f.placing,zone:f.placing&&!atRail?zoneAt(x,y,innerWidth,innerHeight):'cancel'};
  }
  function move(e){
    const f=finger.current;
    if(!f||e.pointerId!==f.id)return;
    const x=e.clientX,y=e.clientY;
    if(!f.moved){
      const dx=Math.abs(x-f.x),dy=Math.abs(y-f.y);
      if(Math.hypot(dx,dy)<10)return;
      clearTimeout(f.timer);
      if(!f.held&&e.pointerType==='touch'&&dy>dx){stop();return}
      f.moved=true;suppressRelease();
    }
    lift({item:f.a,x,y,splitAxis,...target(f,x,y)});
  }
  function finish(e){
    const f=finger.current;
    if(!f||f.id!==e.pointerId)return;
    stop();
    if(!f.moved)return;
    const x=e.clientX,y=e.clientY;
    const dest=target(f,x,y);
    if(dest.extract)extract(f.a);
    else if(dest.zone!=='cancel')launch(f.a,{x,y});
  }
  return a=>enabled?{
    onPointerDown:e=>begin(e,a),onPointerMove:move,onPointerUp:finish,
    onPointerCancel:stop,onLostPointerCapture:stop,onContextMenu:e=>e.preventDefault()
  }:{};
}
