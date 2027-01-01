import {useEffect,useRef} from 'react';
import {holdDelay} from './touchTiming.mjs';

// One finger owns the lift. While it stays down, the other hand can tap
// additional items or scroll the list without changing the held item.
export function useFileDrag({list,label,ignore,items,selected,pick,limit,canLift,local,release,toast,onHold}){
  const hold=useRef(null);
  const reset=()=>{
    const s=hold.current;
    if(!s)return false;
    clearTimeout(s.timer);cancelAnimationFrame(s.frame);
    s.target?.removeAttribute('data-drop-folder');
    if(label.current)label.current.hidden=true;hold.current=null;
    return !!s.selecting;
  };
  useEffect(()=>{
    const prevent=e=>{if(hold.current?.selecting&&e.cancelable)e.preventDefault()};
    document.addEventListener('touchmove',prevent,{passive:false});
    window.addEventListener('blur',reset);
    window.addEventListener('resize',reset);
    return ()=>{
      reset();document.removeEventListener('touchmove',prevent);
      window.removeEventListener('blur',reset);window.removeEventListener('resize',reset);
    };
  },[]);
  function cellAt(x,y){
    const cell=document.elementFromPoint(x,y)?.closest('[data-file-index]');
    return cell&&list.current?.contains(cell)?cell:null;
  }
  function paint(s){
    const hint=label.current;
    hint.hidden=false;
    hint.textContent=s.payload.length>1?'Объектов · '+s.payload.length:s.item.name;
    const x=Math.max(4,Math.min(innerWidth-hint.offsetWidth-4,s.x+12));
    const y=Math.max(4,Math.min(innerHeight-hint.offsetHeight-4,s.y-52));
    hint.style.transform='translate('+x+'px,'+y+'px)';
  }
  function update(s){
    const cell=cellAt(s.x,s.y);
    const end=cell?Number(cell.dataset.fileIndex):-1;
    const row=items[end];
    const folder=local&&row?.type==='folder'&&!s.payload.includes(row.id);
    if(canLift&&(s.moving||folder||s.initial.includes(s.item.id)||
       s.x<0||s.y<0||s.x>=innerWidth||s.y>=innerHeight)){
      if(!s.moving){s.moving=true;pick(s.payload)}
      const next=folder?cell:null;
      if(next!==s.target){
        s.target?.removeAttribute('data-drop-folder');
        next?.setAttribute('data-drop-folder','true');
        s.target=next;
      }
      paint(s);
    }else if(end>=0&&s.end!==end){
      // A plain vertical sweep on unselected files still selects a range.
      s.end=end;
      const range=items.slice(Math.min(end,s.index),Math.max(end,s.index)+1).map(v=>v.id);
      pick([...new Set([...s.initial,...range])].slice(0,limit));
    }
  }
  function pan(s){
    if(s!==hold.current)return;
    s.frame=null;
    const node=list.current;
    if(!node||s.other)return;
    const box=node.getBoundingClientRect();
    if(s.x<box.left||s.x>=box.right||s.y<box.top||s.y>=box.bottom)return;
    const band=Math.min(54,box.height*.18);
    const amount=Math.min(0,s.y-box.top-band)+Math.max(0,s.y-box.bottom+band);
    if(!amount)return;
    const old=node.scrollTop;
    node.scrollTop+=Math.sign(amount)*Math.ceil(Math.abs(amount)*.26);
    if(node.scrollTop===old)return;
    update(s);s.frame=requestAnimationFrame(()=>pan(s));
  }
  const controls=(item,index,enabled)=>({
    onPointerDown:e=>{
      if(!e.isPrimary||e.button!==0)return;
      reset();ignore.current=false;
      if(!enabled)return;
      const s=hold.current={item,index,id:e.pointerId,x:e.clientX,y:e.clientY,
        startX:e.clientX,startY:e.clientY,initial:selected};
      const node=e.currentTarget;
      s.timer=setTimeout(()=>{
        if(!node.isConnected||hold.current!==s)return;
        if(selected.length>=limit&&!selected.includes(item.id)){
          ignore.current=true;reset();toast('Можно выбрать до '+limit+' объектов');return;
        }
        s.selecting=true;ignore.current=true;
        s.payload=selected.includes(item.id)?selected:[...selected,item.id];
        try{node.setPointerCapture(s.id)}catch{reset();return}
        if(s.payload!==selected)pick(s.payload);
      },holdDelay());
    },
    onPointerMove:e=>{
      const s=hold.current;
      if(!s||s.id!==e.pointerId)return;
      const dist=Math.hypot(e.clientX-s.startX,e.clientY-s.startY);
      if(!s.selecting){if(dist>10)reset();return}
      if(dist<10&&!s.moving&&s.end==null)return;
      s.x=e.clientX;s.y=e.clientY;update(s);
      if(!s.frame&&!s.other)s.frame=requestAnimationFrame(()=>pan(s));
    },
    onPointerUp:e=>{
      const s=hold.current;
      if(!s||s.id!==e.pointerId)return;
      const cell=s.target;
      reset();
      if(s.selecting&&!s.other&&!s.moving&&s.end==null&&s.payload.length===1&&
         Math.hypot(e.clientX-s.startX,e.clientY-s.startY)<10)onHold?.();
      if(!s.selecting||s.other||!canLift)return;
      const {clientX:x,clientY:y}=e;
      if(x<0||y<0||x>=innerWidth||y>=innerHeight){
        pick(s.payload);release(s.payload,null,e);return;
      }
      if(cell&&cell===cellAt(x,y))release(s.payload,items[Number(cell.dataset.fileIndex)].id,e);
    },
    onPointerCancel:e=>{if(hold.current?.id===e.pointerId)reset()},
    onLostPointerCapture:e=>{if(hold.current?.id===e.pointerId)reset()}
  });
  function other(e){
    const s=hold.current;
    if(!s||s.id===e.pointerId||e.pointerType!=='touch')return;
    e.stopPropagation();
    if(e.type==='pointerdown'){
      if(!s.selecting||!canLift||s.other||!list.current.contains(e.target)){reset();return}
      const node=list.current;
      s.other={id:e.pointerId,x:e.clientX,y:e.clientY,top:node.scrollTop,cell:cellAt(e.clientX,e.clientY)};
      try{node.setPointerCapture(e.pointerId)}catch{reset();return}
      if(!s.moving){s.moving=true;pick(s.payload)}
      update(s);return;
    }
    const p=s.other;
    if(p?.id!==e.pointerId)return;
    if(e.type==='pointercancel'||e.type==='lostpointercapture'){reset();return}
    const dy=e.clientY-p.y;
    if(Math.hypot(e.clientX-p.x,dy)>10)p.scroll=true;
    if(p.scroll)list.current.scrollTop=p.top-dy;
    if(e.type==='pointerup'){
      s.other=null;
      if(!p.scroll&&p.cell&&p.cell===cellAt(e.clientX,e.clientY)){
        const id=items[Number(p.cell.dataset.fileIndex)]?.id;
        if(id&&id!==s.item.id){
          if(s.payload.includes(id))s.payload=s.payload.filter(key=>key!==id);
          else if(s.payload.length<limit)s.payload=[...s.payload,id];
          else toast('Можно выбрать до '+limit+' объектов');
          pick(s.payload);
        }
      }
    }
    update(s);
  }
  return {reset,controls,capture:{
    onPointerDownCapture:e=>{if(e.isPrimary)ignore.current=false;other(e)},
    onPointerMoveCapture:other,onPointerUpCapture:other,onPointerCancelCapture:other,onLostPointerCaptureCapture:other
  }};
}
