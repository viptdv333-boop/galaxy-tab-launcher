import {holdDelay,liftDelay} from './touchTiming.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeftRight,BatteryMedium,Bluetooth,CalendarPlus,Cast,Check,CheckCheck,ChevronLeft,ChevronRight,FilePlus2,Keyboard,LayoutGrid,MailPlus,Minus,Pencil,Plus,Presentation,Scan,Search,ShieldCheck,SlidersHorizontal,SquarePen,UserRoundPlus,Wifi,X} from 'lucide-react';
import {tasks,panelNames} from './edgeTasks.mjs';
import {suppressRelease} from './usePanelSwipe';

const icons={
  capture:[Scan,'#7653e9'],note:[SquarePen,'#f07335'],mail:[MailPlus,'#147bdf'],event:[CalendarPlus,'#139977'],
  contact:[UserRoundPlus,'#ec6551'],todo:[CheckCheck,'#665be8'],word:[FilePlus2,'#195fc9'],slides:[Presentation,'#d8522b'],
  search:[Search,'#4e79df'],cast:[Cast,'#4581ad'],soundMixer:[SlidersHorizontal,'#9050c9'],battery:[BatteryMedium,'#139469'],
  bluetooth:[Bluetooth,'#326ee9'],wifi:[Wifi,'#008cbd'],vpn:[ShieldCheck,'#398c8e'],shortcuts:[Keyboard,'#607092']
};
// Reuse the same built-in actions and pictograms in shortcut menus and in Tasks.
export function ActionSymbol({app,Icon}){
  const [Symbol,tint]=icons[app.command];
  return <span className="symbol actionSymbol" style={{'--command-tint':tint}} title={app.ownerName}>
    <Symbol size="58%" strokeWidth={1.9}/>
    <span className="actionOwner"><Icon app={{id:app.owner,icon:app.ownerIcon,name:app.ownerName}}/></span>
  </span>;
}
export function AppActions({app,close,fail,liftCommand}){
  const held=useRef();
  const dockAction=app.fromHome&&window.androidShell?.actionDrag;
  const finish=(phase,e)=>{
    const p=held.current;
    if(!p||e&&e.pointerId!==p.contact)return;
    clearTimeout(p.timer);held.current=null;
    if(p.dock){
      p.menu.style.opacity='';
      p.dock(phase,p.owner,p.key,e?.clientX,e?.clientY);
    }
  };
  const stop=e=>finish('cancel',e?.pointerId!=null?e:null);
  useEffect(()=>{
    window.addEventListener('blur',stop);
    return ()=>{stop();window.removeEventListener('blur',stop)};
  },[]);
  // With touch-action:none Chromium keeps the same contact alive while the
  // shortcut replaces its menu. A swipe before the hold scrolls the menu.
  const press=(e,id)=>{
    if(!liftCommand&&!dockAction||e.button!==0||e.isPrimary===false)return;
    stop();
    const menu=e.currentTarget.closest('.menu,.dockPopover');
    const p=held.current={x:e.clientX,y:e.clientY,contact:e.pointerId,top:menu.scrollTop,menu,root:e.currentTarget.closest('.screen')};
    e.currentTarget.setPointerCapture(e.pointerId);
    p.timer=setTimeout(()=>{
      if(held.current!==p||!p.menu.isConnected)return;
      suppressRelease();
      if(liftCommand)liftCommand(p,id);
      else{
        p.dock=dockAction;p.owner=app.baseKey||app.appKey;p.key=id;
        menu.style.opacity='0';
        p.dock('start',p.owner,id,p.x,p.y);
      }
    },holdDelay());
  };
  const move=e=>{
    const p=held.current;
    if(!p||e.pointerId!==p.contact)return;
    if(p.dock){p.dock('move',p.owner,p.key,e.clientX,e.clientY);return}
    if(!p.scroll&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>10){
      clearTimeout(p.timer);p.scroll=true;suppressRelease();
    }
    if(p.scroll)p.menu.scrollTop=p.top+p.y-e.clientY;
  };
  const busy=useRef(false);
  const run=async id=>{
    if(busy.current)return;
    busy.current=true;
    close?.();
    try{
      if(!await window.androidShell.appAction(app.baseKey||app.appKey||app.id,id))fail?.('Действие недоступно');
    }catch{fail?.('Не удалось выполнить действие')}
    finally{busy.current=false}
  };
  return app.actions?.map(id=>{
    const [Symbol]=icons[id];
    return <button key={id} role="menuitem" data-app-action={id} onPointerDown={e=>press(e,id)}
      data-home-drag={!!dockAction||undefined} onPointerMove={move} onPointerUp={e=>finish('drop',e)} onPointerCancel={stop} onLostPointerCapture={stop} onClick={()=>run(id)}>
      <Symbol size={20} strokeWidth={1.85}/>{tasks[id][0]}
    </button>;
  });
}
function Mark({id}){
  const [Symbol,color]=icons[id];
  return <i className="actionIcon" style={{'--tint':color}}><Symbol strokeWidth={1.85}/></i>;
}
export function PanelChooser({p,change,edit,orderPanels}){
  const order=[...p.panels,...Object.keys(panelNames).filter(k=>!p.panels.includes(k))];
  return <div className="edgePanelPicker">
    <div><h3>Панели</h3><button aria-label="Поменять порядок панелей" disabled={p.panels.length<2}
      onClick={orderPanels}><ArrowLeftRight size={18}/>Порядок</button></div>
    <div>{order.map(id=>{
      const on=p.panels.includes(id),name=panelNames[id];
      return <div key={id}>
        <button role="checkbox" aria-label={name} aria-checked={on} disabled={on&&p.panels.length===1}
          onClick={()=>change({panels:on?p.panels.filter(k=>k!==id):[...p.panels,id]})}>
          <b>{on&&<Check size={16} strokeWidth={3}/>}</b>
          {id==='apps'?<LayoutGrid/>:<CheckCheck/>}<span>{name}</span></button>
        <button aria-label={'Изменить · '+name} disabled={!on} onClick={()=>edit(id)}>Изменить</button>
      </div>
    })}</div>
    <small>Первой откроется панель слева. Для переключения проведите по панели в сторону.</small>
  </div>;
}

export function PanelOrder({p,available,entry,Icon,back,change}){
  const finger=useRef(),rail=useRef();
  const [drag,show]=useState(null);
  const shift=(from,to)=>{
    if(from<0||to<0||from===to||to>=p.panels.length)return;
    const panels=p.panels.slice();
    panels.splice(to,0,...panels.splice(from,1));
    change({panels});
  };
  const start=(e,index)=>{
    if(finger.current||!e.isPrimary||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const boxes=Array.from(rail.current.children,n=>n.getBoundingClientRect());
    finger.current={id:e.pointerId,index,x:e.clientX,y:e.clientY,boxes};
  };
  const move=e=>{
    const s=finger.current;
    if(!s||s.id!==e.pointerId)return;
    const dx=e.clientX-s.x;
    if(!s.moved&&Math.hypot(dx,e.clientY-s.y)<6)return;
    s.moved=true;
    s.over=s.boxes.findIndex(r=>e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom);
    const rect=s.boxes[s.index];
    show({index:s.index,over:s.over,offset:s.over<0?0:rect.left-s.boxes[s.over].left,x:Math.max(s.boxes[0].left-rect.left,Math.min(dx,s.boxes.at(-1).right-rect.right))});
  };
  const clear=()=>{finger.current=null;show(null)};
  const finish=e=>{
    const s=finger.current;
    if(!s||s.id!==e.pointerId)return;
    move(e);clear();
    if(s.moved){suppressRelease();shift(s.index,s.over)}
  };
  const tasksShown=p.tasks.filter(id=>available.includes(id)).slice(0,6);
  return <section className="edgeSheet edgeOrder" role="dialog" aria-label="Порядок панелей">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Порядок панелей</strong></header>
    <p>Перетащите панель на нужное место. Первой открывается панель слева.</p>
    <div className="edgeOrderRail" ref={rail}>{p.panels.map((id,index)=>{
      const name=panelNames[id],active=drag?.index===index;
      return <div key={id} data-panel={id} data-over={drag?.over===index&&!active||undefined}>
        <button className="edgeOrderCard" aria-label={name} data-moving={active||undefined}
          style={active?{transform:'translateX('+drag.x+'px) scale(1.045)'}:drag?.over===index?{transform:'translateX('+drag.offset+'px)'}:undefined}
          onPointerDown={e=>start(e,index)} onPointerMove={move} onPointerUp={finish}
          onPointerCancel={clear} onLostPointerCapture={clear} onContextMenu={e=>e.preventDefault()}
          onKeyDown={e=>{
            if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();shift(index,index+(e.key==='ArrowLeft'?-1:1))}
          }}>
          <span className="edgeOrderSample" aria-hidden="true">
            {id==='apps'?(p.items.length?p.items.slice(0,6).map(k=><Icon key={k} app={entry(k)}/>):<LayoutGrid/>):
              (tasksShown.length?tasksShown.map(k=><Mark key={k} id={k}/>):<CheckCheck/>)}
          </span>
          <strong>{name}</strong>
        </button>
        <div className="edgeOrderMoves">
          <button aria-label={name+' влево'} disabled={!index} onClick={()=>shift(index,index-1)}><ChevronLeft/></button>
          <span>{index+1}</span>
          <button aria-label={name+' вправо'} disabled={index===p.panels.length-1} onClick={()=>shift(index,index+1)}><ChevronRight/></button>
        </div>
      </div>
    })}</div>
    <footer><button onClick={back}>Готово</button></footer>
  </section>;
}

export function PanelDots({panels,current,select}){
  if(panels.length<2)return null;
  return <nav className="edgePages" aria-label="Выбор панели">{panels.map(id=>
    <button key={id} aria-label={'Панель «'+panelNames[id]+'»'} aria-pressed={current===id} onClick={()=>select(id)}><i/></button>
  )}</nav>;
}

export function TaskRail({p,available,editing,change,open,edit,shift}){
  const finger=useRef(),list=useRef();
  const [target,over]=useState('');
  const pins=p.tasks.filter(id=>available.includes(id));
  const [drag,track]=useState(null);
  const manage=key=>change({tasks:p.tasks.filter(id=>id!==key)});
  const start=(e,key)=>{
    if(finger.current||!e.isPrimary||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current={key,id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),delay:liftDelay(180),top:list.current.scrollTop};
  };
  const move=e=>{
    const s=finger.current;
    if(!s||s.id!==e.pointerId)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(!s.mode){
      if(Math.hypot(dx,dy)<10)return;
      suppressRelease();
      s.mode=editing&&performance.now()-s.t>=s.delay?'reorder':!editing&&Math.abs(dx)>Math.abs(dy)?'swipe':'scroll';
    }
    if(s.mode==='scroll')list.current.scrollTop=s.top-dy;
    if(s.mode==='reorder'){
      const rect=list.current.getBoundingClientRect(),y=e.clientY;
      if(y<rect.top+30||y>rect.bottom-30)list.current.scrollTop+=y<rect.top+30?-13:13;
      s.to=document.elementFromPoint(e.clientX,y)?.closest('[data-task]')?.dataset.task;
      over(s.to||'');track({id:s.key,x:e.clientX,y:e.clientY});
    }
  };
  const stop=()=>{finger.current=null;over('');track(null)};
  const end=e=>{
    const s=finger.current;
    if(!s||s.id!==e.pointerId)return;
    stop();
    if(!s.mode&&!editing&&e.pointerType==='touch'){
      suppressRelease();
      if(Math.hypot(e.clientX-s.x,e.clientY-s.y)<10)open(s.key);
      return;
    }
    if(s.mode==='swipe')shift(e.clientX-s.x);
    if(s.mode==='reorder'&&s.to&&s.key!==s.to){
      const tasks=p.tasks.slice(),i=tasks.indexOf(s.key),j=tasks.indexOf(s.to);
      if(i<0||j<0)return;
      tasks.splice(i,1);tasks.splice(j,0,s.key);change({tasks});
    }
  };
  return <>
    <div className="edgeStack edgeTaskStack" ref={list}>
      <strong>Задачи</strong>
      <div className="edgePins">{pins.map(id=><div className="edgeItem" key={id} data-task={id} data-to={id===target||undefined}>
        <button aria-label={tasks[id][0]} onClick={()=>{if(!editing)open(id)}} onPointerDown={e=>start(e,id)}
          onPointerMove={move} onPointerUp={end} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={e=>e.preventDefault()}>
          <Mark id={id}/><small>{tasks[id][0]}</small>
        </button>
        {editing&&<button className="edgeRemove" aria-label={'Убрать · '+tasks[id][0]} onClick={()=>manage(id)}><Minus size={15}/></button>}
      </div>)}</div>
      {!pins.length&&<button aria-label="Добавить задачи" onClick={edit}><Plus/></button>}
    </div>
    {drag&&<div className="edgeFloatingAction" style={{left:drag.x,top:drag.y}}><Mark id={drag.id}/></div>}
    {!editing&&<footer><button aria-label="Изменить задачи" onClick={edit}><Pencil size={20}/></button></footer>}
  </>;
}

export function TaskEditor({p,available,change,back,close}){
  return <section role="dialog" aria-label="Редактор задач" className="edgeSheet edgeTaskEditor">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Задачи</strong>
      <button aria-label="Закрыть" onClick={close}><X/></button></header>
    <p>Коснитесь действия, чтобы добавить или убрать его. Для перемещения удерживайте значок на боковой панели.</p>
    <div className="edgeTaskOptions">{available.map(id=>{
      const on=p.tasks.includes(id);
      const [label,info]=tasks[id];
      return <button key={id} data-option={id} aria-pressed={on} onClick={()=>change({tasks:on?p.tasks.filter(t=>t!==id):[...p.tasks,id]})}>
        <Mark id={id}/><span>{label}<small>{info}</small></span>{on?<Check/>:<Plus/>}
      </button>
    })}</div>
    <footer><button onClick={back}>Готово</button></footer>
  </section>;
}
