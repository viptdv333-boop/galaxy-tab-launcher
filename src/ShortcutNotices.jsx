import React,{useEffect,useState,useRef} from 'react';
import {Trash2,ChevronLeft,ChevronRight,Bell} from 'lucide-react';
import {visibleDuringQuiet} from './quiet.mjs';

// Keep preview text only while this particular shortcut menu is open.
export default function ShortcutNotices({app,count,quiet,all,opened}){
  const [data,update]=useState(null),[selected,select]=useState(''),[busy,setBusy]=useState(false);
  const [failed,fail]=useState(''),[retry,refresh]=useState(0);
  const start=useRef(),moved=useRef(false),pending=useRef(false);
  const appKey=app.id;
  useEffect(()=>window.androidShell.onNotificationsChanged?.(()=>refresh(n=>n+1)),[]);
  useEffect(()=>{
    if(busy)return;
    let alive=true;
    const timer=setTimeout(()=>window.androidShell.notifications({action:'preview',appKey}).then(result=>{
      if(!alive||pending.current)return;
      update(result?.status==='ok'&&Array.isArray(result.items)?result.items:[]);
    }).catch(()=>{if(alive)update([])}),115);
    return ()=>{alive=false;clearTimeout(timer)};
  },[appKey,count,retry,busy]);
  const rows=(data||[]).filter(n=>n.appKey===appKey&&!(n.until>Date.now())&&
    visibleDuringQuiet(quiet,'panel',n)&&visibleDuringQuiet(quiet,'badges',n));
  const index=Math.max(0,rows.findIndex(n=>n.token===selected));
  const item=rows[index];
  const change=step=>{
    if(pending.current||rows.length<2)return;
    fail('');select(rows[(index+step+rows.length)%rows.length].token);
  };
  const launch=async()=>{
    if(pending.current||!item)return;
    pending.current=true;setBusy(true);fail('');
    const result=await window.androidShell.notifications({action:'preview-open',appKey,token:item.token}).catch(()=>null);
    pending.current=false;
    if(result?.status==='ok'){opened();return}
    setBusy(false);fail('Не удалось открыть приложение');refresh(n=>n+1);
  };
  const dismiss=async()=>{
    if(pending.current||!item)return;
    pending.current=true;setBusy(true);fail('');
    const token=item.token;
    const result=await window.androidShell.notifications({action:'preview-dismiss',appKey,token}).catch(()=>null);
    if(result?.removed?.includes(token)){
      update(list=>list?.filter(n=>n.token!==token));
      select(rows[index+1]?.token||rows[index-1]?.token||'');
    }else{fail('Не удалось убрать уведомление');refresh(n=>n+1);}
    pending.current=false;setBusy(false);
  };
  return <div className="shortcutNotices" role="group" aria-label={'Уведомления · '+app.name}
    onClick={e=>e.stopPropagation()}>
    <div className="shortcutNoticeTop">
      <button className="noticeShortcut" disabled={busy} onClick={all}><Bell size={17}/>Уведомления <span>{count}</span></button>
      {item&&<button className="dropNotice" aria-label="Убрать это уведомление" disabled={busy} onClick={dismiss}><Trash2 size={19}/></button>}
    </div>
    {item?<button className="shortcutMessage" aria-label={'Открыть '+app.name+(item.title?' · '+item.title:'')} disabled={busy} onPointerDown={e=>{
      if(e.button!==0||e.isPrimary===false)return;
      start.current={id:e.pointerId,x:e.clientX,y:e.clientY};moved.current=false;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }} onPointerCancel={()=>{start.current=null;moved.current=true}}
      onPointerUp={e=>{
        const s=start.current;if(!s||s.id!==e.pointerId)return;
        start.current=null;
        const dx=e.clientX-s.x,dy=e.clientY-s.y;
        moved.current=Math.hypot(dx,dy)>10;
        if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(dy)*1.2)change(dx<0?1:-1);
      }}
      onClick={e=>{if(!moved.current||e.detail===0)launch()}}>
      <span key={item.token} aria-live="polite">
        <strong dir="auto">{item.title||app.name}</strong>
        <span dir="auto">{item.body||'Открыть приложение'}</span>
      </span>
    </button>:<span className="shortcutMessage" role="status">{data?'Нет доступных уведомлений':'Загрузка…'}</span>}
    {(rows.length>1||!data&&count>1)&&<div className="shortcutNoticePager" style={{visibility:data?'visible':'hidden'}}>
      <button disabled={busy} aria-label="Предыдущее уведомление" onClick={()=>change(-1)}><ChevronLeft/></button>
      <span>{index+1} из {rows.length}</span>
      <button disabled={busy} aria-label="Следующее уведомление" onClick={()=>change(1)}><ChevronRight/></button>
    </div>}
    {failed&&<small role="alert">{failed}</small>}
  </div>;
}
