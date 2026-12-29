import {useLayoutEffect,useRef,useState} from 'react';

// Mount the actual drawer or notification shade once, then drive only
// composited properties as the finger moves. No state update per pixel.
export function useHomePull(panel){
  const [preview,show]=useState('');
  const layer=useRef(null),motion=useRef(null);
  function paint(m){
    const node=layer.current;
    if(!node||m!==motion.current||m.ending)return;
    if(!m.node){
      m.node=node;
      m.sheet=node.querySelector('.catalog,.inbox');
      m.reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      node.style.animation='none';
      node.dataset.pulling='true';
    }
    const t=Math.min(1,m.distance/Math.min(230,innerHeight*.32));
    const fraction=m.closing?1-t:1-(1-t)**2;
    node.style.opacity=String(fraction);
    if(m.sheet&&!m.reduced){
      const dy=(m.closing?1:-1)*m.sign*(1-fraction)*Math.min(180,innerHeight*.25);
      m.sheet.style.transform='translate3d(0,'+dy+'px,0) scale('+(0.94+.06*fraction)+')';
    }
  }
  const clear=m=>{
    if(m?.node){
      m.node.style.opacity='';
      delete m.node.dataset.pulling;
      if(m.sheet)m.sheet.style.transform='';
    }
    if(m?.timer)clearTimeout(m.timer);
    motion.current=null;
    show('');
  };
  function reset(){
    const m=motion.current;
    if(!m)return;
    m.animations?.forEach(a=>a.cancel());
    clear(m);
  }
  function track(s,dy,kind){
    if(!s.pull){
      reset();
      const m={kind,closing:panel==='apps',sign:dy>0?1:-1};
      s.pull=m;motion.current=m;
      if(!m.closing)show(kind);
    }
    const m=s.pull;
    m.distance=Math.max(0,dy*m.sign);
    paint(m);
  }
  function release(s,dx,dy){
    const m=s.pull;
    if(!m||m!==motion.current)return '';
    const commit=dy*m.sign>Math.max(m.closing?65:54,Math.abs(dx)*1.16);
    const visible=m.closing?!commit:commit;
    const action=commit?(m.closing?'close':m.kind):'';
    if(!m.node||m.reduced||!m.node.animate){clear(m);return action;}
    m.ending=true;
    const timing={duration:visible?155:105,easing:'cubic-bezier(.2,.75,.25,1)'};
    const {node,sheet}=m;
    m.animations=[node.animate([{opacity:node.style.opacity},{opacity:visible?1:0}],timing)];
    if(sheet)m.animations.push(sheet.animate([{transform:sheet.style.transform},{transform:visible?'none':'translateY('+((m.closing?15:-15)*m.sign)+'vh) scale(.96)'}],timing));
    if(visible){clear(m);return action;}
    // Keep a fading sheet inert. Navigation or a new contact aborts this
    // transition, so a late completion can never close another panel.
    m.timer=setTimeout(()=>{if(motion.current===m)clear(m)},timing.duration);
    if(m.closing)show(m.kind);
    return action;
  }
  useLayoutEffect(()=>{if(motion.current)paint(motion.current)},[preview]);
  useLayoutEffect(()=>()=>{clearTimeout(motion.current?.timer)},[]);
  return {layer,visible:panel||preview,track,release,reset};
}
