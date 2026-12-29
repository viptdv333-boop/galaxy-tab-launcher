import React,{useLayoutEffect,useRef,useState} from 'react';
import {Minus,Plus,Wifi,Bluetooth,Sun,ChevronRight} from 'lucide-react';
import './screen-zoom.css';

function Sample({pct,base,dragCancel}){
  const pages=useRef(),[page,set]=useState(0),contact=useRef(null);
  function settle(index){
    const node=pages.current;
    node.removeAttribute('data-sliding');
    node.scrollTo({left:node.clientWidth*index,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function start(e){
    if(!e.isPrimary||e.button!==0){cancel();return}
    const node=pages.current;
    node.setPointerCapture(e.pointerId);
    contact.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:node.scrollLeft,from:Math.round(node.scrollLeft/node.clientWidth),time:e.timeStamp};
  }
  function slide(e){
    const d=contact.current;
    if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x;
    if(!d.sliding){
      if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(e.clientY-d.y))return;
      d.sliding=true;pages.current.dataset.sliding='true';
    }
    pages.current.scrollLeft=d.left-dx;
  }
  function cancel(){
    const d=contact.current;
    if(!d)return false;
    contact.current=null;
    if(d.sliding)settle(d.from);
    return true;
  }
  function finish(e){
    const d=contact.current;
    if(!d||d.id!==e.pointerId)return;
    slide(e);contact.current=null;
    if(!d.sliding)return;
    const dx=d.x-e.clientX,distance=Math.abs(dx);
    const turn=distance>=Math.min(96,pages.current.clientWidth*.2)||(distance>32&&distance>.45*(e.timeStamp-d.time));
    settle(turn?Number(dx>0):d.from);
  }
  useLayoutEffect(()=>{
    dragCancel.current=cancel;
    return ()=>{dragCancel.current=null};
  },[dragCancel]);
  return <div className="zoomExamples">
    <div ref={pages} className="zoomPages" style={{fontSize:14*pct/base}} aria-hidden="true"
      onPointerDown={start} onPointerMove={slide} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onScroll={e=>set(Math.round(e.target.scrollLeft/e.target.clientWidth))}>
      <div className="zoomMessages">
        <span>Как насчёт прогулки?</span><span>Давай! Встретимся в парке?</span><span>Да, у фонтана.</span>
      </div>
      <div className="zoomList">{[[Wifi,'Wi-Fi','#207ae7'],[Bluetooth,'Bluetooth','#2276cc'],[Sun,'Дисплей','#ed8333']].map(([Icon,text,color])=>
        <div key={text}><i style={{background:color}}><Icon size="1em"/></i>{text}<ChevronRight size="1em"/></div>)}</div>
    </div>
    <div className="zoomDots">{['Сообщения','Настройки'].map((label,i)=>
      <button key={i} aria-label={'Пример • '+label} aria-pressed={page===i} onClick={()=>settle(i)}/>)}</div>
  </div>;
}
export function ScreenZoom({s,pct,change,apply,busy,dragCancel}){
  const {options,value,recommended}=s.scale,idx=options.indexOf(pct),last=options.length-1;
  return <>
    <Sample pct={pct} base={value} dragCancel={dragCancel}/>
    <section className="zoomScale">
      <strong className="zoomValue" aria-live="polite">{pct}%</strong>
      <div className="zoomControls">
        <button aria-label="Уменьшить масштаб" disabled={idx<=0} onClick={()=>change(options[idx-1])}><Minus/></button>
        <div>
          <div className="zoomTrack" aria-hidden="true" style={{'--progress':idx/last*100+'%'}}>
            {options.map(v=><i key={v} className={v<=pct?'filled':''}/>)}
          </div>
          <input aria-label="Масштаб экрана" type="range" min={0} max={last} step={1}
            aria-valuetext={pct+'%'} value={idx} onChange={e=>change(options[+e.target.value])}/>
        </div>
        <button aria-label="Увеличить масштаб" disabled={idx>=last} onClick={()=>change(options[idx+1])}><Plus/></button>
      </div>
      <button className="zoomDefault" disabled={pct===recommended} onClick={()=>change(recommended)}>Рекомендуется {recommended}%</button>
    </section>
    <p>{s.count>1?'Масштаб изменится на всех дублирующих экранах. ':''}Сейчас {value}%. Без подтверждения через 15 секунд вернётся прежний масштаб.</p>
    {pct!==value&&<div className="screenActions"><button onClick={()=>change(value)}>Сбросить</button><button data-mode="apply" onClick={apply}>{busy?'Проверка…':'Применить'}</button></div>}
  </>;
}
