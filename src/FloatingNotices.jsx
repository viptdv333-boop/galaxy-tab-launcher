import React,{useLayoutEffect,useState,useRef} from 'react';
import {X,MoreHorizontal} from 'lucide-react';
import {AppMark} from './Organize';
import './floating-notices.css';
const api=window.smartNotices;
const clamp=(v,max)=>Math.max(0,Math.min(max,Math.round(v)));
const diameter=64;
export default function FloatingNotices(){
  const [data,set]=useState({items:[],revision:0}),[size,measure]=useState([innerWidth,innerHeight]);
  const [position,move]=useState({right:true,y:.22}),[offset,page]=useState(0);
  const contact=useRef(),root=useRef(),[drag,paint]=useState(),[waiting,busy]=useState();
  const [w,h]=size;
  const max=Math.min(5,Math.max(2,Math.floor((h-76)/diameter)));
  const count=data.items.length,more=count>max,limit=more?max-1:max;
  const start=offset>=count?0:offset;
  const cards=data.items.slice(start,start+limit);
  const x=position.right?w-diameter-6:6;
  const height=h-diameter*(cards.length+Number(more));
  const top=clamp(position.y*height,height);
  const target={x:Math.round(w/2)-36,y:h-80};
  const cancel=()=>{contact.current=null;paint(null)};
  useLayoutEffect(()=>{
    document.documentElement.classList.add('smartHost');
    const stop=api.subscribe(next=>{
      if(contact.current&&!next.items.some(i=>i.id===contact.current.id))cancel();
      set(next);page(0);
    });
    const resize=()=>{cancel();measure([innerWidth,innerHeight])};
    window.addEventListener('resize',resize);
    return ()=>{stop();window.removeEventListener('resize',resize)};
  },[]);
  useLayoutEffect(()=>{
    if(!root.current||!count)return;
    const boxes=[...root.current.children].map(el=>{
      const r=el.getBoundingClientRect();
      return {x:Math.round(r.left),y:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)};
    });
    api.shape(data.revision,boxes);
  },[data,size,drag,position,start]);
  async function act(id,kind){
    if(waiting)return;
    busy(id);
    try{await api.act(id,kind)}catch{}finally{busy(null)}
  }
  const point=(e,s)=>({
    id:s.id,left:clamp(e.clientX-s.dx,w-diameter),top:clamp(e.clientY-s.dy,h-diameter),
    remove:Math.hypot(e.clientX-target.x-36,e.clientY-target.y-36)<=46
  });
  const track=e=>{
    const s=contact.current;
    if(!s||s.pointer!==e.pointerId)return;
    if(!s.dragging&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<9)return;
    s.dragging=true;paint(point(e,s));
  };
  const end=e=>{
    const s=contact.current;if(!s||s.pointer!==e.pointerId)return;
    track(e);cancel();
    if(!s.dragging)return act(s.id,'open');
    const p=point(e,s);
    if(p.remove)return act(s.id,'remove');
    move({right:p.left+32>w/2,y:clamp(p.top-s.index*diameter,height)/Math.max(1,height)});
  };
  return <div ref={root} className="smartIcons" onContextMenu={e=>e.preventDefault()}>
    {drag&&<div className="smartRemove" data-over={drag.remove} aria-label="Убрать значок" style={{left:target.x,top:target.y}}><X size={30}/></div>}
    {cards.map((item,index)=>{
      const moving=drag?.id===item.id;
      const left=moving?drag.left:x,y=moving?drag.top:top+index*diameter;
      return <button key={item.id} style={{left,top:y,zIndex:moving?2:1}}
        aria-label={'Открыть во всплывающем окне · '+item.name} aria-busy={waiting===item.id}
        onPointerDown={e=>{
          if(contact.current||e.button!==0||!e.isPrimary||waiting)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          contact.current={pointer:e.pointerId,id:item.id,index,x:e.clientX,y:e.clientY,dx:e.clientX-left,dy:e.clientY-y};
        }} onPointerMove={track} onPointerUp={end} onPointerCancel={cancel}
        onLostPointerCapture={e=>{if(e.pointerId===contact.current?.pointer)cancel()}}
        onClick={e=>{if(!e.detail&&!contact.current)act(item.id,'open')}}>
        <AppMark item={item}/><b>{item.count>99?'99+':item.count}</b>
      </button>;
    })}
    {more&&<button aria-label="Следующие уведомления" style={{left:x,top:top+cards.length*diameter}} onClick={()=>page(start+limit>=count?0:start+limit)}><MoreHorizontal/></button>}
  </div>;
}
