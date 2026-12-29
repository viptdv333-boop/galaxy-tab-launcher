import {useRef} from 'react';
// Chromium may synthesize a release click on the new view after the held
// control disappears. Cancel that click only, never a subsequent tap.
export function suppressRelease(){
  const reset=()=>{
    window.removeEventListener('pointerdown',reset,true);
    window.removeEventListener('click',consume,true);
    window.removeEventListener('blur',reset);
  };
  function consume(e){
    reset();
    if(e.detail!==0){e.preventDefault();e.stopImmediatePropagation();}
  }
  window.addEventListener('pointerdown',reset,true);
  window.addEventListener('click',consume,true);
  window.addEventListener('blur',reset);
}
// Let Chromium handle vertical scrolling. Notification cards own their individual swipes.
export function usePanelSwipe({close,switchPanel,enabled,expand}){
  const start=useRef(),block=useRef(false);
  return {
    onPointerDownCapture(e){
      start.current=null;block.current=false;
      if(!enabled||e.button!==0||e.isPrimary===false||e.target.closest('input,.shadeGrip,.gridGrip,.noticeCard,.powerLayer,.mediaStrip.hasPlayer'))return;
      start.current={x:e.clientX,y:e.clientY,id:e.pointerId,header:!!e.target.closest('header,.miniPanel')};
    },
    onPointerCancelCapture(){start.current=null},
    onPointerUpCapture(e){
      const s=start.current;
      if(!s||s.id!==e.pointerId||!enabled)return;
      start.current=null;
      const dx=e.clientX-s.x,dy=e.clientY-s.y;
      if(Math.abs(dx)>Math.max(58,Math.abs(dy)*1.35)){
        block.current=true;switchPanel();
      }else if(s.header&&expand&&dy>Math.max(34,Math.abs(dx)*1.35)){
        block.current=true;expand();
      }else if(s.header&&-dy>Math.max(34,Math.abs(dx)*1.35)){
        block.current=true;close();
      }
      if(block.current){suppressRelease();e.stopPropagation();}
    },
    onClickCapture(e){
      if(block.current&&e.detail!==0){e.stopPropagation();e.preventDefault()}
      block.current=false;
    }
  };
}
