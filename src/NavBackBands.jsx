import React,{useRef,useEffect} from 'react';
import {ChevronLeft} from 'lucide-react';
import {suppressRelease} from './usePanelSwipe';

// Mirror the native SideSplit.BackStroke rules on our own launcher pages.
// Only capture the narrow edges. The desktop still owns paging and pinch.
export function NavBackBands({level,back}){
  const touch=useRef(null);
  function clear(){
    const s=touch.current;
    if(!s)return;
    touch.current=null;
    s.hint.hidden=true;
  }
  useEffect(()=>{
    const cancelOther=e=>{if(touch.current&&e.pointerId!==touch.current.id)clear()};
    window.addEventListener('pointerdown',cancelOther,true);
    window.addEventListener('blur',clear);
    return ()=>{
      clear();
      window.removeEventListener('pointerdown',cancelOther,true);
      window.removeEventListener('blur',clear);
    };
  },[level]);
  function down(e,left){
    if(!e.isPrimary||e.pointerType!=='touch')return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touch.current={id:e.pointerId,left,x:e.clientX,y:e.clientY,time:e.timeStamp,hint:e.currentTarget.firstElementChild};
  }
  function move(e){
    const s=touch.current;
    if(!s||s.id!==e.pointerId)return false;
    const dx=(s.left?1:-1)*(e.clientX-s.x),dy=Math.abs(e.clientY-s.y);
    if(dx< -6||dy>Math.max(16,dx*.88)||e.timeStamp-s.time>1350){clear();return false}
    const progress=Math.min(1,Math.max(0,(dx-6)/(50-level*6)));
    s.hint.hidden=!progress;
    s.hint.style.top=(e.clientY-19)+'px';
    s.hint.style[s.left?'left':'right']=(progress*25-17)+'px';
    s.hint.dataset.ready=String(progress===1);
    return progress===1;
  }
  function up(e){
    const commit=move(e);clear();
    if(commit){suppressRelease();back()}
  }
  return [true,false].map(left=><div key={String(left)} className="navBackEdge" aria-hidden="true"
    data-side={left?'left':'right'} style={{width:3+level*2}}
    onPointerDown={e=>down(e,left)} onPointerMove={move} onPointerUp={up}
    onLostPointerCapture={clear} onPointerCancel={clear}>
    <span hidden><ChevronLeft size={22} strokeWidth={2.4}/></span>
  </div>);
}
