import React,{useLayoutEffect,useRef,useState} from 'react';
import {Check} from 'lucide-react';

// Mirror the driver preview in Displays.cs. Only the secondary display moves,
// even when the gesture starts on the primary display.
function proposed(items,index,draft){
  const primary=items.find(s=>s.primary);
  return items.map((s,i)=>{
    if(index!==i)return s;
    const next={...s,...draft};
    if((next.rotation^s.rotation)&1)[next.w,next.h]=[next.h,next.w];
    if(primary&&!s.primary&&items.length===2){
      const side=next.side;
      if(side){
        next.x=side===1?-next.w:side===2?primary.w:0;
        next.y=side===3?-next.h:side===4?primary.h:0;
      }else{
        if(s.x===-s.w)next.x=-next.w;
        if(s.y===-s.h)next.y=-next.h;
      }
    }
    return next;
  });
}
function layout(items,height){
  const x=Math.min(...items.map(s=>s.x)),y=Math.min(...items.map(s=>s.y));
  const w=Math.max(...items.map(s=>s.x+s.w))-x,h=Math.max(...items.map(s=>s.y+s.h))-y;
  const scale=Math.min(254/w,height/h);
  return items.map(s=>({left:127+(s.x-x-w/2)*scale,top:height/2+(s.y-y-h/2)*scale,width:s.w*scale,height:s.h*scale}));
}
function sideOf(d,dx,dy){
  const x=(d.x+dx)/d.rx,y=(d.y+dy)/d.ry;
  if(Math.max(Math.abs(x),Math.abs(y))<.36)return 0;
  return Math.abs(x)>=Math.abs(y)?x<0?1:2:y<0?3:4;
}
export function DisplayMap({items,index,dirty,draft,dragCancel,rate,name,sides,choose,move}){
  const other=items.findIndex(s=>!s.primary);
  const dual=items.length===2&&other!==-1&&items.some(s=>s.primary)&&items.every(s=>s.count===1);
  const enabled=dual&&(!dirty||index===other);
  const gesture=useRef(null),skip=useRef(false);
  const [hint,show]=useState(null);
  const proposedItems=proposed(items,index,draft);
  const preview=hint?.side?proposed(items,other,{...draft,side:hint.side}):proposedItems;
  const height=dual?144:103;
  const boxes=layout(preview,height);
  const cancel=()=>{
    if(!gesture.current)return false;
    skip.current=true;gesture.current=null;show(null);return true;
  };
  useLayoutEffect(()=>{
    cancel();
    dragCancel.current=cancel;
    return ()=>{dragCancel.current=null};
  },[items,index,enabled]);
  function down(e,i){
    if(!e.isPrimary||e.button!==0){cancel();return}
    skip.current=false;
    if(!enabled)return;
    const nodes=e.currentTarget.parentNode.querySelectorAll('button');
    const a=nodes[other].getBoundingClientRect(),b=nodes[1-other].getBoundingClientRect();
    const rx=(a.width+b.width)/2,ry=(a.height+b.height)/2;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={id:e.pointerId,i,left:e.clientX,top:e.clientY,rx,ry,
      x:a.left-b.left+(a.width-b.width)/2,y:a.top-b.top+(a.height-b.height)/2};
  }
  function drag(e){
    const d=gesture.current;
    if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.left,dy=e.clientY-d.top;
    if(!d.moving&&Math.hypot(dx,dy)<9)return;
    d.moving=true;
    const sign=d.i===other?1:-1;
    const side=sideOf(d,sign*dx,sign*dy);
    if(side!==d.side){d.side=side;show({side,i:d.i})}
  }
  function end(e){
    const d=gesture.current;
    if(!d||d.id!==e.pointerId)return;
    drag(e);
    gesture.current=null;show(null);
    if(!d.moving)return;
    skip.current=true;
    if(!d.side||e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight)return;
    const project=proposed(items,other,{...draft,side:d.side})[other];
    const original=proposed(items,other,{...draft,side:0})[other];
    move(other,original.x===project.x&&original.y===project.y?0:d.side);
  }
  return <section className="screenMap" data-movable={enabled||undefined}>
    <div className="displayPlan" onPointerDownCapture={e=>{if(!e.isPrimary)cancel()}} style={{height}} aria-label="Расположение дисплеев">
      {items.map((s,i)=><button key={i} aria-label={name(s,i)} onClick={e=>{if(e.detail&&skip.current)return;choose(i)}}
        onPointerDown={e=>down(e,i)} onPointerMove={drag} onPointerUp={end}
        onPointerCancel={cancel} onLostPointerCapture={cancel} data-dragging={hint?.i===i||undefined}
        aria-pressed={index===i} style={boxes[i]}>
        {s.count>1?Array.from({length:s.count},(_,n)=>1+n+items.slice(0,i).reduce((sum,r)=>sum+r.count,0)).join(' | '):1+items.slice(0,i).reduce((sum,r)=>sum+r.count,0)}
      </button>)}
    </div>
    {dual&&<p role="status" className="planHint">{hint?hint.side?name(items[other],other)+' · '+sides[hint.side]:'Отпустите для отмены':
      enabled?'Перетащите экран в нужное место':'Сначала примените или сбросьте изменения'}</p>}
    {preview.map((s,i)=><button className="screenTitle" key={i} aria-pressed={index===i} onClick={()=>choose(i)}>
      <span>{name(s,i)}<small>{[s.primary?'Основной экран':'Дополнительный экран',s.count>1?'Дублирование':'',s.w+' × '+s.h,rate(s.hz)].filter(Boolean).join(' · ')}</small></span>
      {index===i&&<Check size={19}/>}</button>)}
  </section>;
}
