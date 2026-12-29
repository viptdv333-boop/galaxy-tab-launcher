import React,{useRef,useLayoutEffect} from 'react';
import {suppressRelease} from './usePanelSwipe';
import './quick-grid.css';

export const rowsKey='tablet.quickRows';
export function readRows(){
  const n=Number(localStorage.getItem(rowsKey));
  return [1,2,3,4].includes(n)?n:4;
}

// The handle owns its contacts. The rest of the shade still scrolls normally.
function Grip({open,change,rows,limit}){
  const active=useRef(null);
  const sizing=rows!=null;
  const reset=()=>{
    const s=active.current;
    if(!s)return;
    active.current=null;
    s.node.style.removeProperty('--pull');
    delete s.node.dataset.pulling;
  };
  const cancel=()=>{
    const s=active.current;
    if(!s)return;
    reset();
    if(sizing&&s.value!==s.start)change(s.start);
  };
  const adjust=v=>change(Math.min(limit,Math.max(1,v)));
  const step=()=>sizing?adjust(rows===limit?1:rows+1):change(!open);
  return <button type="button" className="gridGrip"
    aria-label={sizing?'Число рядов быстрых кнопок':open?'Скрыть названия кнопок':'Показать названия кнопок'}
    aria-expanded={sizing?undefined:open}
    {...(sizing?{role:'slider','aria-valuemin':1,'aria-valuemax':limit,'aria-valuenow':rows,'aria-orientation':'vertical'}:{})}
    onKeyDown={e=>{
      if(!sizing)return;
      const next={ArrowDown:rows+1,ArrowRight:rows+1,ArrowUp:rows-1,ArrowLeft:rows-1,Home:1,End:limit}[e.key];
      if(next!==undefined){e.preventDefault();adjust(next)}
    }}
    onPointerDown={e=>{
      if(e.button!==0||!e.isPrimary||active.current)return;
      const node=e.currentTarget;
      node.setPointerCapture(e.pointerId);
      const sample=sizing&&node.closest('[data-block]').querySelector('.layoutSample');
      const unit=sample?sample.firstElementChild?.offsetHeight+parseFloat(getComputedStyle(sample).rowGap):0;
      active.current={id:e.pointerId,node,x:e.clientX,y:e.clientY,start:rows,value:rows,unit:unit||48,max:0};
    }}
    onPointerMove={e=>{
      const s=active.current;if(s?.id!==e.pointerId)return;
      const dy=e.clientY-s.y,dx=e.clientX-s.x;
      s.max=Math.max(s.max,Math.hypot(dx,dy));
      if(s.max<7)return;
      if(!s.axis)s.axis=Math.abs(dy)>Math.abs(dx)?'y':'x';
      if(s.axis==='x')return;
      if(sizing){
        const next=Math.min(limit,Math.max(1,s.start+Math.round(dy/s.unit)));
        if(next!==s.value){change(next);s.value=next}
      }else{
        s.node.dataset.pulling='true';
        s.node.style.setProperty('--pull',Math.max(-6,Math.min(6,dy*.24))+'px');
      }
    }}
    onPointerUp={e=>{
      const s=active.current;if(s?.id!==e.pointerId)return;
      reset();suppressRelease();
      const dy=e.clientY-s.y,dx=e.clientX-s.x;
      if(Math.max(s.max,Math.hypot(dx,dy))<9)step();
      else if(!sizing&&s.axis!=='x'&&Math.abs(dy)>Math.max(21,Math.abs(dx)*1.2))change(dy>0);
    }}
    onPointerCancel={e=>{if(active.current?.id===e.pointerId)cancel()}}
    onLostPointerCapture={e=>{if(active.current?.id===e.pointerId)cancel()}}
    onContextMenu={e=>e.preventDefault()}
    onClick={e=>{if(!e.detail)step()}}>
    <i/>{sizing&&<span>{rows} × 4</span>}
  </button>;
}

export function GridResize({rows,change,count}){
  const limit=Math.ceil(count/4);
  return limit>1?<Grip rows={Math.min(rows,limit)} change={change} limit={limit}/>:null;
}

export function QuickGrid({open,change,order,rows,renderTile,style}){
  const host=useRef(null);
  const reveal=useRef(false);
  useLayoutEffect(()=>{
    const root=host.current;
    if(!reveal.current||!root)return;
    reveal.current=false;
    const panel=root.closest('section.quick');
    if(!panel)return;
    const r=root.getBoundingClientRect(),box=panel.getBoundingClientRect();
    const distance=open?Math.min(r.top-box.top-5,Math.max(0,r.bottom-box.bottom+5)):Math.min(0,r.top-box.top-5);
    if(Math.abs(distance)>1)panel.scrollBy({top:distance,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  },[open]);
  const visible=open?order:order.slice(0,rows*4);
  return <div ref={host} className="quickGrid" style={style} data-labels={open}>
    <div className="switches" role="group" aria-label="Быстрые действия">{visible.map(key=>renderTile(key,open))}</div>
    <Grip open={open} change={next=>{if(next!==open){reveal.current=true;change(next)}}}/>
  </div>;
}
