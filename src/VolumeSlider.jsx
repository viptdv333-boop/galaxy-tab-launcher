import React,{useRef,useState} from 'react';

// A tap anywhere on the volume track must never unmute the speakers.
// Measure travel from the initial contact, even when it starts far from the thumb.
export function VolumeSlider({label,value,disabled=false,change}){
  const gesture=useRef(null);
  const [preview,show]=useState(null);
  const level=preview??value;
  function start(e){
    if(disabled||!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    const el=e.currentTarget;
    el.focus({preventScroll:true});
    el.setPointerCapture(e.pointerId);
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,base:value,width:Math.max(1,el.getBoundingClientRect().width-8)};
  }
  function move(e){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.next==null){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
      if(Math.abs(dx)<=Math.abs(dy)){gesture.current=null;return}
    }
    g.next=Math.max(0,Math.min(100,Math.round(g.base+dx*100/g.width)));
    show(g.next);
  }
  function end(e){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    if(e.type==='pointerup')move(e);
    gesture.current=null;
    show(null);
    if(!disabled&&e.type==='pointerup'&&g.next!=null&&g.next!==g.base)change('volume',g.next,1);
  }
  return <>
    <input type="range" min="0" max="100" aria-label={label} aria-valuetext={level+'%'}
      disabled={disabled} value={level} style={{'--p':level+'%',touchAction:'pan-y'}}
      onMouseDown={e=>e.preventDefault()} onPointerDown={start} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onChange={e=>{if(!gesture.current)change('volume',e.target.valueAsNumber,100)}}/>
    <span>{level}%</span>
  </>;
}
