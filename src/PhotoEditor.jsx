import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronLeft,Eye,RotateCcw,ZoomIn,ZoomOut} from 'lucide-react';
import {effects,cropAt,fingers,frameOf,photoVars} from './photoCrop.mjs';
import {frames,frameColors} from './wallFrames.mjs';
import './photo-editor.css';

function EffectChoices({frame,place,saving}){
  const start=useRef(),swiped=useRef(false),list=useRef();
  const select=index=>place({...frame,effect:effects[index][0]});
  useLayoutEffect(()=>{
    list.current.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[frame.effect]);
  return <div ref={list} role="group" aria-label="Эффекты" className="wallEffects"
    onPointerDown={e=>{
      if(!e.isPrimary){start.current=null;swiped.current=true;return}
      if(saving||e.button!==0)return;
      swiped.current=false;
      start.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    }}
    onPointerMove={e=>{
      const s=start.current;
      if(s&&s.id===e.pointerId&&Math.abs(e.clientX-s.x)>12){
        swiped.current=true;e.currentTarget.setPointerCapture(e.pointerId);
      }
    }}
    onPointerUp={e=>{
      const s=start.current;start.current=null;
      if(!s||s.id!==e.pointerId||saving)return;
      const x=e.clientX-s.x,y=e.clientY-s.y;
      if(Math.abs(x)<Math.max(28,Math.abs(y)*1.25))return;
      swiped.current=true;
      const index=effects.findIndex(([key])=>key===frame.effect);
      select(Math.max(0,Math.min(effects.length-1,index-Math.sign(x))));
    }}
    onPointerCancel={()=>{start.current=null;swiped.current=true}}>
    {effects.map(([key,title,filter],i)=><button key={key} aria-pressed={key===frame.effect} disabled={saving}
      onClick={e=>{if(!e.detail||!swiped.current)select(i)}}>
      <span><i style={{filter}}/>{key===frame.effect&&<Check/>}</span>{title}
    </button>)}
  </div>;
}
function FrameChoices({frame,saving,place}){
  const off=frame.shape==='none';
  const change=patch=>place({...frame,...patch});
  const center=e=>e.currentTarget.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
  return <div className="wallFrameTools">
    <div className="wallShapes" role="group" aria-label="Форма рамки">
      {frames.map(({key,title,path})=><button key={key} disabled={saving} aria-pressed={frame.shape===key} aria-label={title}
        onClick={e=>{center(e);change({shape:key})}}>
        <svg style={key==='oval'?{transform:'scaleY(.7)'}:undefined} viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">{path?<path d={path}/>:
          <g stroke="currentColor" strokeWidth="6" fill="none"><circle cx="50" cy="50" r="39"/><path d="M22 22L78 78"/></g>}</svg>
      </button>)}
    </div>
    <div className="wallColors" role="group" aria-label="Цвет рамки">
      {frameColors.map(([hex,name])=><button key={hex} aria-label={name} disabled={saving||off} aria-pressed={!off&&frame.color===hex}
        onClick={e=>{center(e);change({color:hex})}}><i style={{backgroundColor:hex}}>{!off&&frame.color===hex&&<Check/>}</i></button>)}
    </div>
    <label className="wallAlpha">Прозрачность
      <input type="range" aria-label="Прозрачность рамки" min="0" max="100" value={Math.round(100*(1-frame.opacity))}
        disabled={saving||off} onChange={e=>change({opacity:(100-e.target.valueAsNumber)/100})}/>
      <span aria-live="polite">{Math.round(100*(1-frame.opacity))}%</span>
    </label>
  </div>;
}
function Wallpaper({frame,preview,vars}){
  return <div className={preview?'tryWallpaper':'cropLayers'} style={vars} aria-hidden="true">
    <div className="wallpaperPhoto"/>
    {frame.shape!=='none'&&<div className="wallMat"/>}
  </div>;
}

export default function PhotoEditor({source,back,apply,peek,preview}){
  const [frame,set]=useState(source.frame),[url,show]=useState(''),[error,tell]=useState('');
  const [saving,busy]=useState(false),[hint,guide]=useState(true);
  const [tools,chooseTools]=useState('effect');
  const [aspect,resize]=useState(innerWidth/innerHeight);
  const pad=useRef(),points=useRef(new Map()),base=useRef(),current=useRef(frame),editor=useRef();
  const place=value=>{current.current=value;set(value);guide(false)};
  useLayoutEffect(()=>{
    const path=URL.createObjectURL(source.file);
    show(path);
    const reset=()=>{points.current.clear();base.current=null;resize(innerWidth/innerHeight)};
    window.addEventListener('resize',reset);window.addEventListener('blur',reset);
    return ()=>{URL.revokeObjectURL(path);window.removeEventListener('resize',reset);window.removeEventListener('blur',reset)};
  },[source.file]);
  useEffect(()=>{const id=setTimeout(()=>guide(false),3800);return ()=>clearTimeout(id)},[]);
  useEffect(()=>{
    if(!peek||!window.BroadcastChannel)return;
    const channel=new BroadcastChannel('tablet.wall-preview');
    channel.postMessage({file:source.file,ratio:source.ratio,frame});
    const clear=()=>channel.postMessage(null);
    window.addEventListener('pagehide',clear);
    return ()=>{window.removeEventListener('pagehide',clear);clear();channel.close()};
  },[peek,source,frame]);
  const rebase=()=>{
    const box=pad.current.getBoundingClientRect();
    base.current=points.current.size?{box,start:fingers(points.current.values(),box),frame:current.current}:null;
  };
  const track=e=>points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const down=e=>{
    if(saving||points.current.size>=2||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);track(e);rebase();guide(false);
  };
  const move=e=>{
    if(!points.current.has(e.pointerId)||!base.current)return;
    track(e);
    const {box,start,frame}=base.current,now=fingers(points.current.values(),box);
    place(cropAt(frame,box.width,box.height,source.ratio,start,now,now.distance/start.distance));
  };
  const release=e=>{if(points.current.delete(e.pointerId))rebase()};
  const zoom=value=>{
    const {width,height}=pad.current.getBoundingClientRect(),mid={x:width/2,y:height/2};
    place(cropAt(current.current,width,height,source.ratio,mid,mid,value/current.current.zoom));
    rebase();
  };
  const done=async()=>{
    if(saving)return;
    busy(true);tell('');
    try{await apply(source,current.current);if(editor.current)back()}
    catch{busy(false);tell('Не удалось сохранить обои. Проверьте свободное место.')}
  };
  const vars=photoVars(url,source.ratio,frame);
  const overlay=document.querySelector('.screen');
  return <section ref={editor} role="dialog" aria-modal="true" aria-label="Обои главного экрана" className="photoEditor"
    style={{...vars,'--aspect':aspect}} data-peek={peek} onContextMenu={e=>e.preventDefault()}>
    {peek&&overlay&&createPortal(<Wallpaper preview vars={vars} frame={frame}/>,overlay)}
    {peek&&<button className="closePeek" aria-label="Вернуться к настройке обоев" onClick={()=>preview(false)}><span><ChevronLeft/>К настройке</span></button>}
    <header>
      <button disabled={saving} aria-label="Назад без сохранения" onClick={back}><ChevronLeft/></button>
      <strong>Главный экран</strong>
      <button disabled={saving} aria-label="Предпросмотр со значками" onClick={()=>preview(true)}><Eye/></button>
      <button className="applyPhoto" disabled={saving} onClick={done}>{saving?'Сохранение…':'Готово'}</button>
    </header>
    <div className="cropSpace">
      <div className="cropPad" ref={pad} aria-label="Перемещение и масштабирование фото"
        onPointerDown={down} onPointerMove={move} onPointerCancel={release} onPointerUp={release} onLostPointerCapture={release}
        onWheel={e=>{if(!saving)zoom(frame.zoom*Math.exp(-e.deltaY*.001))}}>
        <Wallpaper frame={frame}/>
        {hint&&<span>Переместите фото или разведите два пальца</span>}
      </div>
    </div>
    <footer>
      {error&&<div role="alert">{error}</div>}
      <div className="wallZoom">
        <button disabled={saving||frame.zoom<=1} aria-label="Уменьшить" onClick={()=>zoom(frame.zoom-.25)}><ZoomOut/></button>
        <input type="range" min="1" max="4" step=".01" value={frame.zoom} disabled={saving} aria-label="Масштаб обоев" onChange={e=>zoom(+e.target.value)}/>
        <button disabled={saving||frame.zoom>=4} aria-label="Увеличить" onClick={()=>zoom(frame.zoom+.25)}><ZoomIn/></button>
        <span aria-live="polite">{Math.round(frame.zoom*100)}%</span>
        <button disabled={saving} aria-label="Сбросить кадр и эффект" onClick={()=>place(frameOf())}><RotateCcw/></button>
      </div>
      <div role="group" aria-label="Оформление обоев" className="wallTools">
        <button disabled={saving} aria-pressed={tools==='frame'} onClick={()=>chooseTools('frame')}>Рамка</button>
        <button disabled={saving} aria-pressed={tools==='effect'} onClick={()=>chooseTools('effect')}>Эффект</button>
      </div>
      {tools==='frame'?<FrameChoices {...{frame,place,saving}}/>:<EffectChoices {...{frame,place,saving}}/>}
    </footer>
  </section>;
}
