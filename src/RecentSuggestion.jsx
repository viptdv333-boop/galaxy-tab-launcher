import React,{useEffect,useRef} from 'react';
import {holdDelay} from './touchTiming.mjs';
import {suppressRelease} from './usePanelSwipe';

// The strip has no scrolling of its own. Capture the first contact so a
// finger can leave the button without tapping controls behind the preview.
export function RecentSuggestion({app,Icon,open,placement,drop}){
  const press=useRef(),skip=useRef(false);
  function cancel(){
    const p=press.current;
    if(!p)return;
    clearTimeout(p.timer);press.current=null;skip.current=true;
    if(p.lifted)placement.cancel(p);
  }
  useEffect(()=>{
    const another=e=>{if(press.current&&e.pointerId!==press.current.id)cancel()};
    window.addEventListener('pointerdown',another,true);
    window.addEventListener('blur',cancel);
    window.addEventListener('resize',cancel);
    return ()=>{
      window.removeEventListener('pointerdown',another,true);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('resize',cancel);
      cancel();
    };
  },[]);
  function down(e){
    if(e.isPrimary===false||e.button!==0)return;
    skip.current=false;
    const p=press.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);
    p.timer=setTimeout(()=>{
      if(press.current!==p)return;
      p.lifted=true;skip.current=true;suppressRelease();
      placement.start(p,app);
    },holdDelay());
  }
  function move(e){
    const p=press.current;
    if(!p||p.id!==e.pointerId)return;
    if(p.lifted)placement.move(p,e);
    else if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>9)cancel();
  }
  function up(e){
    const p=press.current;
    if(!p||p.id!==e.pointerId)return;
    move(e);
    clearTimeout(p.timer);press.current=null;
    if(p.lifted)placement.drop(p,e,null,zone=>drop(app,zone));
  }
  return <button aria-label={'Открыть '+app.name} title={app.name}
    onPointerDown={down} onPointerMove={move} onPointerUp={up}
    onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()}
    onClick={e=>{if(!skip.current||!e.detail)open(app);skip.current=false}}>
    <Icon app={app}/>
  </button>;
}
