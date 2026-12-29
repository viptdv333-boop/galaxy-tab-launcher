import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,Columns2,PictureInPicture2,PanelLeft,PanelRight,PanelTop,PanelBottom,X} from 'lucide-react';

export const locations=[['left','Слева',PanelLeft],['right','Справа',PanelRight],['top','Сверху',PanelTop],['bottom','Снизу',PanelBottom]];

export function WindowPositions({back,arrange}){
  return <>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Позиция окна</strong></header>
    {locations.map(([side,name,Icon])=><button key={side} role="menuitem" data-side={side} onClick={()=>arrange(side)}><Icon/>{name}</button>)}
  </>;
}

// A gesture on the grid still edits the shortcut. Window placement is explicit.
// Keep the request scoped to this menu so Back or an outside tap cancels a slow launch.
export function ShortcutWindows({api,id,choose,close,notify}){
  const ticket=useRef(null),[waiting,busy]=useState(false);
  const cancel=()=>{
    if(!ticket.current)return;
    ticket.current=null;
    api.windowMode('cancel-pair',[]).catch(()=>{});
  };
  useEffect(()=>cancel,[id]);
  const popup=async()=>{
    if(ticket.current)return;
    const request=ticket.current={};
    busy(true);
    const ok=await api.windowMode('popup-app',[id],null).catch(()=>false);
    if(ticket.current!==request)return;
    ticket.current=null;
    if(ok)close();
    else{busy(false);notify('Не удалось открыть всплывающее окно')}
  };
  return <div className="shortcutWindows" onClick={e=>e.stopPropagation()}>
    {waiting?<button role="menuitem" onClick={()=>{cancel();busy(false)}}><X/>Отменить открытие</button>:<>
      <button role="menuitem" data-place="split" onClick={choose}><Columns2/>Разделить экран</button>
      <button role="menuitem" data-place="popup" onClick={popup} aria-label="Во всплывающем окне"><PictureInPicture2/>В окне</button>
    </>}
  </div>;
}
