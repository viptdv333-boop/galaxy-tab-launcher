import React,{useLayoutEffect,useRef,useState} from 'react';
import {Wifi,Bluetooth,Sun,Moon,Volume2,VolumeX,Headphones,SlidersHorizontal,Bell,Cast,MonitorSmartphone,ChevronUp,ChevronDown,Settings2,ChevronLeft} from 'lucide-react';
import {GridResize} from './QuickGrid';
import {suppressRelease} from './usePanelSwipe';
import './panel-layout.css';

export const blocks={radios:'Wi-Fi и Bluetooth',theme:'Тема',tiles:'Кнопки',brightness:'Яркость',volume:'Громкость',media:'Мультимедиа',links:'Устройства'};
export function placeBlock(ids,from,to){
  if(from===to||from<0||to<0||from>=ids.length||to>=ids.length)return ids;
  const next=ids.slice();
  next.splice(to,0,next.splice(from,1)[0]);return next;
}

// A read-only view. Editing never mounts a second set of radio or power controls.
function Sample({id,order,tools,values,theme}){
  if(id==='radios')return <><span data-active={!!values.wifi}><Wifi/>Wi-Fi</span><span data-active={!!values.bluetooth}><Bluetooth/>Bluetooth</span></>;
  if(id==='theme')return <><span data-active={theme==='light'}><Sun/>Светлая</span><span data-active={theme==='dark'}><Moon/>Тёмная</span></>;
  if(id==='tiles')return <>{order.map(key=>{
    const Glyph=tools.find(t=>t[0]===key)?.[2];
    return Glyph&&<span key={key}><Glyph/></span>;
  })}</>;
  if(id==='brightness'||id==='volume'){
    const Glyph=id==='brightness'?Sun:values.mute?VolumeX:Volume2;
    return <><Glyph/><span className="layoutMeter"><i style={{width:(values[id]??0)+'%'}}/></span>{id==='brightness'?<Moon/>:<Headphones/>}</>;
  }
  if(id==='media')return <><Headphones/>Вывод звука</>;
  return <><SlidersHorizontal/><Bell/><Cast/><MonitorSmartphone/></>;
}

export function PanelLayout({sections,arrange,rows,sizeGrid,order,tools,values,theme,configure,buttons,finish,reset,back}){
  const list=useRef(),hold=useRef(),[selected,select]=useState('');
  const index=sections.indexOf(selected);
  const move=(from,to)=>arrange(placeBlock(sections,from,to));
  const clear=()=>{
    const s=hold.current;if(!s)return;
    hold.current=null;
    cancelAnimationFrame(s.frame);
    for(const row of s.rows){row.el.style.removeProperty('transform');delete row.el.dataset.dragging}
  };
  useLayoutEffect(()=>clear,[]);
  const render=s=>{
    const {host,rows,from,pointerY:y}=s;
    const bounds=host.getBoundingClientRect();
    const top=bounds.top+55,bottom=bounds.bottom-48;
    const scroll=y<top+24?-1:y>bottom-24?1:0;
    const before=host.scrollTop;
    if(scroll)host.scrollTop+=scroll*7;
    const offset=host.scrollTop-s.scroll;
    const dy=y-s.y+offset;
    const source=rows[from];
    const target=rows.findIndex(r=>y+offset>=r.top-s.gap/2&&y+offset<=r.bottom+s.gap/2);
    s.to=y<top||y>bottom||s.xNow<bounds.left||s.xNow>bounds.right?-1:target;
    const space=source.bottom-source.top+s.gap;
    rows.forEach(({el},i)=>{
      const delta=i===from?dy:s.to<0?0:i>from&&i<=s.to?-space:i<from&&i>=s.to?space:0;
      el.style.transform='translateY('+delta+'px)'+(i===from?' scale(1.025)':'');
    });
    if(scroll&&before!==host.scrollTop)s.frame=requestAnimationFrame(()=>render(s));
  };
  const down=(e,from)=>{
    if(e.button!==0||!e.isPrimary||hold.current)return;
    const host=list.current.closest('.quickSub');
    const rows=[...list.current.children].map(el=>{
      const {top,bottom}=el.getBoundingClientRect();return {top,bottom,el};
    });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    hold.current={id:e.pointerId,host,from,rows,scroll:host.scrollTop,gap:parseFloat(getComputedStyle(list.current).rowGap),
      x:e.clientX,y:e.clientY,to:-1};
  };
  const drag=e=>{
    const s=hold.current;
    if(!s||e.pointerId!==s.id)return;
    if(!s.moved&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<8)return;
    s.moved=true;s.rows[s.from].el.dataset.dragging='true';
    s.xNow=e.clientX;s.pointerY=e.clientY;
    cancelAnimationFrame(s.frame);render(s);
  };
  const drop=e=>{
    const s=hold.current;if(!s||s.id!==e.pointerId)return;
    if(s.moved)drag(e);
    clear();
    if(s.moved){
      suppressRelease();e.preventDefault();select('');
      move(s.from,s.to);
    }
  };
  return <div className="panelCanvas">
    <header><button aria-label="Назад без сохранения" onClick={back}><ChevronLeft/></button><button className="configurePanel" onClick={configure}><Settings2/>Настройки панели</button><div className="grow"/>
      <button className="finishEdit" onClick={finish}>Готово</button></header>
    <div className="layoutStack" ref={list}>
      {sections.map((id,i)=><div key={id} data-block={id}>
        <button className="layoutSample" aria-label={blocks[id]} aria-pressed={selected===id}
          onPointerDown={e=>down(e,i)} onPointerMove={drag} onPointerUp={drop}
          onPointerCancel={clear} onLostPointerCapture={clear} onContextMenu={e=>e.preventDefault()}
          onClick={()=>select(selected===id?'':id)}
          onKeyDown={e=>{
            if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();select(id);move(i,i+(e.key==='ArrowUp'?-1:1))}
          }}>
          <Sample {...{id,tools,values,theme}} order={id==='tiles'?order.slice(0,rows*4):order}/>
        </button>
        {id==='tiles'&&<>
          <button className="editPanelGrid" onClick={buttons}>Изменить</button>
          <GridResize rows={rows} count={order.length} change={sizeGrid}/>
        </>}
      </div>)}
    </div>
    <footer>{selected?<><strong>{blocks[selected]}</strong>
      <button disabled={index===0} aria-label={blocks[selected]+' выше'} onClick={()=>move(index,index-1)}><ChevronUp/></button>
      <button disabled={index===sections.length-1} aria-label={blocks[selected]+' ниже'} onClick={()=>move(index,index+1)}><ChevronDown/></button></>:
      <><span>Перетащите раздел или коснитесь его</span><button onClick={reset}>Сбросить</button></>}
    </footer>
  </div>;
}
