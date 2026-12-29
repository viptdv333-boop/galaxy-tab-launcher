import {useEffect,useRef} from 'react';
import {suppressRelease} from './usePanelSwipe';

// A pair must start inside the same notification. One finger retains the
// list's native momentum, the card's dismissal and the pop-up drag gesture.
function measure(touches){
  const [a,b]=touches;
  return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
    gap:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
}
export function stretchDirection(from,to){
  const dx=Math.abs(to.x-from.x),dy=to.y-from.y,spread=to.gap-from.gap;
  if(Math.abs(dy)>Math.max(28,dx*1.25,Math.abs(spread)*.7))return Math.sign(dy);
  if(Math.abs(spread)>Math.max(30,dx*1.4,Math.abs(dy)*1.4))return Math.sign(spread);
  return 0;
}
export function useNoticeStretch(){
  const waiting=useRef(),pair=useRef();
  useEffect(()=>{
    function begin(e){
      if(pair.current){pair.current.valid=false;return}
      const pending=waiting.current;
      if(!pending||e.touches.length<2)return;
      const card=pending.card;
      const valid=e.touches.length===2&&e.cancelable&&[...e.touches].every(t=>
        t.target.closest?.('.noticeCard')===card&&t.target.closest?.('.noticeText'));
      if(e.cancelable)e.preventDefault();
      waiting.current=null;
      const from=measure(e.touches);
      pair.current={card,valid:pending.cancel()&&valid,from,to:from,apply:pending.apply};
      suppressRelease();
    }
    function move(e){
      const p=pair.current;
      if(!p)return;
      if(e.cancelable)e.preventDefault();
      if(e.touches.length===2)p.to=measure(e.touches);
    }
    function end(e){
      const p=pair.current;
      if(!p||e.touches.length)return;
      pair.current=null;
      if(!p.valid||!p.card.isConnected)return;
      const dir=stretchDirection(p.from,p.to);
      if(dir)p.apply(dir);
    }
    function abort(){
      pair.current=null;
      const p=waiting.current;
      waiting.current=null;
      p?.cancel();
    }
    const back=e=>{if(pair.current){abort();e.preventDefault();e.stopImmediatePropagation()}};
    window.addEventListener('touchstart',begin,{passive:false,capture:true});
    window.addEventListener('touchmove',move,{passive:false,capture:true});
    window.addEventListener('touchend',end,true);
    window.addEventListener('touchcancel',abort,true);
    window.addEventListener('shade-back',back,true);
    window.addEventListener('blur',abort);
    return ()=>{
      window.removeEventListener('touchstart',begin,true);
      window.removeEventListener('touchmove',move,true);
      window.removeEventListener('touchend',end,true);
      window.removeEventListener('touchcancel',abort,true);
      window.removeEventListener('shade-back',back,true);
      window.removeEventListener('blur',abort);
      abort();
    };
  },[]);
  return {
    watch(card,cancel,apply){waiting.current={card,cancel,apply}},
    forget(card){
      if(waiting.current?.card===card)waiting.current=null;
      if(pair.current?.card===card)pair.current=null;
    }
  };
}
