import {suppressRelease} from './usePanelSwipe';
import {feedbackDelay} from './touchTiming.mjs';
import React,{useState,useEffect,useLayoutEffect,useRef} from 'react';
import {useInkZoom} from './useInkZoom';
import {history,empty,frame,crop,stroke,renderInk,flatten} from './shotInk.mjs';
import ShotText from './ShotText.jsx';
import {ScanText,Scan,ChevronsDown,LoaderCircle,X,Crop,Pencil,Hash,Share2,Trash2,Check,Undo2,Redo2,Eraser,Minimize2,Copy,Download,SquareDashed} from 'lucide-react';
import './snip.css';

const api=(...a)=>window.androidShell.snip(...a);
const clamp=x=>Math.min(1,Math.max(0,x));
const area=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});
const bounds=r=>({left:r.x*100+'%',top:r.y*100+'%',width:r.w*100+'%',height:r.h*100+'%'});
// A release after a fast stroke may not produce a click. Accept it once on the same control.
function TouchButton({onClick,disabled,...rest}){
 const held=useRef(null);
 return <button {...rest} disabled={disabled} onClick={onClick}
   onPointerDown={e=>{if(!disabled&&e.isPrimary&&e.button===0&&(e.pointerType==='touch'||e.pointerType==='pen'))held.current=e.pointerId}}
   onPointerCancel={()=>{held.current=null}} onLostPointerCapture={()=>{held.current=null}}
   onPointerUp={e=>{
     if(held.current!==e.pointerId)return;
     held.current=null;suppressRelease();
     const b=e.currentTarget.getBoundingClientRect();
     if(!disabled&&e.clientX>=b.left&&e.clientX<b.right&&e.clientY>=b.top&&e.clientY<b.bottom)onClick(e);
   }}/>;
}
function Tool({label,act,children,chosen,disabled}){
 return <TouchButton aria-label={label} aria-pressed={chosen} disabled={disabled} className={chosen?'chosen':''} onClick={act}>{children}</TouchButton>
}
export default function Snip(){
 const [picture,setPicture]=useState(null),[view,show]=useState('select'),[rect,select]=useState(null);
 const [tool,setTool]=useState('ink'),[tag,setTag]=useState(''),[error,fail]=useState(''),[busy,block]=useState(false);
 const [{actions,future},change]=React.useReducer(history,empty),[color,paint]=useState('#ff495c');
 const [sizes,resize]=useState({ink:4,erase:22}),[options,tune]=useState(false);
 const choose=next=>{
   if(drag.current||busy)return;
   tune(next!=='crop'&&tool===next&&!options);setTool(next);
 };
 const drag=useRef(),canvas=useRef(),original=useRef(),swipeX=useRef(),timer=useRef();
 const [hideTools,setHideTools]=useState(false);
 const held=useRef(null),inProgress=useRef(false),living=useRef(true);
 const [stopReason,finishScroll]=useState('');
 const [zoom,zoomToWidth]=useState(false);
 const stop=()=>{held.current=null;};
 const scroll=async()=>{
   if(!picture?.scrollable||inProgress.current||busy)return;
   inProgress.current=true;block(true);clearTimeout(timer.current);
   try{
     do{
       const next=await api('scroll');
       if(!living.current)return;
       if(next?.status!=='ok'){
         finishScroll(({end:'Конец страницы',changed:'Окно изменилось',ambiguous:'Кадры не совпали',limit:'Достигнут предел длины'})[next?.status]||'Захват остановлен');
         setPicture(prev=>({...prev,scrollable:false}));
         break;
       }
       setPicture(next);
       if(!next.scrollable){finishScroll('Достигнут предел длины');break;}
     }while(held.current!==null&&living.current);
   }catch{finishScroll('Захват остановлен');}
   finally{inProgress.current=false;stop();if(living.current)block(false);}
 };
 const beginScroll=e=>{
   if(e.button!==0||e.isPrimary===false||busy||held.current!==null)return;
   e.currentTarget.setPointerCapture(e.pointerId);
   held.current=e.pointerId;
   scroll();
 };
 const close=()=>api('close');
 const textOrigin=useRef('tools');
 const openText=()=>{if(!busy){textOrigin.current=view;show('text')}};
 const back=()=>{if(busy)return;if(options){tune(false);return}drag.current=null;select(null);fail('');if(view==='text'){show(textOrigin.current);return;}if(view==='select'||view==='tools')close();else show('tools')};
 const countdown=()=>{clearTimeout(timer.current);timer.current=setTimeout(close,feedbackDelay(6200))};
 useEffect(()=>{
   document.title='Ножницы';
   document.documentElement.classList.add('snipRoot');
   let live=true;living.current=true;
   api('source').then(p=>{if(live)setPicture(p)});
   window.addEventListener('blur',stop);
   return ()=>{live=false;living.current=false;stop();window.removeEventListener('blur',stop)};
 },[]);
 useEffect(()=>{
   const key=e=>{
     if(e.key==='Escape')back();
     if(view==='edit'&&e.ctrlKey&&!e.altKey&&!busy&&!drag.current&&['KeyZ','KeyY'].includes(e.code)){
       e.preventDefault();change(e.code==='KeyY'||e.shiftKey?'redo':'undo');
     }
     if(view==='select'&&e.key==='Enter'&&picture&&!busy)complete(null);
   };
   window.addEventListener('keydown',key);
   const off=window.androidShell.listen?.(e=>{if(e?.snipBack)back()});
   if(view==='tools'&&!busy)countdown();
   return ()=>{off?.();window.removeEventListener('keydown',key);clearTimeout(timer.current)};
 },[view,picture,busy,options]);
 useLayoutEffect(()=>{if(picture&&view!=='select')api('view',view)},[view]);
 async function complete(r){
   if(busy)return;
   block(true);fail('');
   try{
     const result=view==='select'?await api('cut',r):await api('save',flatten(canvas.current,original.current,actions));
     if(result?.done){close();return;}
     if(result?.barsOnly){select(null);setHideTools(false);fail('Выделите область за пределами системных панелей');return;}
     if(!result){select(null);setHideTools(false);throw Error();}
     finishScroll('');zoomToWidth(false);setPicture(result);select(null);change('reset');tune(false);show('tools');
   }catch{fail('Не удалось сохранить снимок')}finally{block(false)}
 }
 async function run(name,arg){
   if(busy)return;
   fail('');block(true);
   try{
     const ok=await api(name,arg);
     if(ok){if(name==='tag')show('tools');else close()}
     else if(name!=='export')fail('Не удалось выполнить действие');
   }catch{fail('Не удалось выполнить действие')}finally{block(false)}
 }
 const draw=()=>renderInk(canvas.current,original.current,actions);
 useLayoutEffect(draw,[actions,view]);
 const magnifier=useInkZoom(view==='edit',actions.findLast(a=>a.crop),()=>{
   if(drag.current){drag.current=null;select(null);draw()}
   tune(false);
 });
 function pointer(e){
   const el=e.currentTarget,b=el.getBoundingClientRect();
   const p={x:clamp((e.clientX-b.left)/b.width),y:clamp((e.clientY-b.top)/b.height)};
   if(e.type==='pointerdown'){
     const eraserTip=view==='edit'&&e.pointerType==='pen'&&e.button===5;
     if(drag.current||e.isPrimary===false||(!eraserTip&&e.button!==0)||busy)return;
     if(options){tune(false);return}
     el.setPointerCapture(e.pointerId);
     const mode=view==='select'?'select':eraserTip?'erase':tool;
     const box=view==='edit'?frame(actions,original.current.naturalWidth,original.current.naturalHeight):null;
     const d=drag.current={id:e.pointerId,start:p,mode,box};
     if(mode==='ink'||mode==='erase'){
       d.action={points:[{x:box.x+p.x*box.w,y:box.y+p.y*box.h}],erase:mode==='erase',color,weight:sizes[mode]*box.w/b.width};
       stroke(el,box,d.action);
     }
     select(null);fail('');return;
   }
   const d=drag.current;if(!d||e.pointerId!==d.id)return;
   if(e.type==='pointercancel'||e.type==='lostpointercapture'){drag.current=null;select(null);draw();return}
   const end=e.type==='pointerup';
   if(end)drag.current=null;
   if(d.action){
     const {box,action}=d;
     action.points.push({x:box.x+p.x*box.w,y:box.y+p.y*box.h});
     stroke(el,box,action,action.points.length-2);
     if(end)change(action);
     return;
   }
   const r=area(d.start,p);
   if(!end)return select(r);
   if(r.w*b.width<4||r.h*b.height<4){select(null);setHideTools(false);return}
   if(view==='select'){select(r);complete(r)}
   else{change({crop:crop(d.box,r)});select(null);setTool('ink')}
 }
 const handlers={onPointerDown:pointer,onPointerMove:pointer,onPointerUp:pointer,onPointerCancel:pointer,onLostPointerCapture:pointer};
 const selection=rect&&<div className="snipBox" style={bounds(rect)}><i/><i/><i/><i/></div>;
 const errorText=error&&<div role="alert">{error}</div>;
 const edit=()=>{change('reset');tune(false);setTool('ink');show('edit')};
 if(!picture)return null;
 if(view==='select')return <main className="shotUI selecting">
   <div className="frozen" style={{height:picture.height}} {...handlers}>
     <img draggable="false" alt="" src={picture.url} onLoad={()=>api('view','select')}/>
     {selection}
   </div>
   {!hideTools&&!rect&&<div className="shotTools" role="toolbar">
    <Tool label="Выделить область" chosen act={()=>setHideTools(true)}><SquareDashed/></Tool>
    <Tool label="Снять весь экран" act={()=>complete(null)}><Scan/></Tool>
    <div className="shotDivider"/><Tool label="Отменить снимок" act={close}><X/></Tool>
   </div>}{errorText}
 </main>;
 if(view==='text')return <ShotText picture={picture} back={back} done={close}/>;
 if(view==='tools')return <main className={'shotUI floating'+(busy?' extending':'')} aria-busy={busy}
   onPointerDown={e=>{clearTimeout(timer.current);swipeX.current=e.clientX}}
   onPointerUp={e=>{if(inProgress.current)return;if(Math.abs(e.clientX-swipeX.current)>50)close();else countdown()}}
   onPointerCancel={()=>{if(!inProgress.current)countdown()}}>
   <button className={'shotThumb'+(picture.steps?' panorama':'')} aria-label="Посмотреть снимок" disabled={busy} onClick={()=>{zoomToWidth(!!picture.steps);show('preview')}}>
     <img src={picture.url} alt=""/>{!!picture.steps&&<b>{picture.steps+1}</b>}
   </button>
   <div role="toolbar" aria-label="Действия со снимком" className="shotTools">
    {(picture.scrollable||stopReason)&&<button className="scrollShot" aria-label={stopReason||'Захват с прокруткой'}
      disabled={!!stopReason} onPointerDown={beginScroll} onLostPointerCapture={stop}
      onPointerUp={stop} onPointerCancel={stop} onContextMenu={e=>e.preventDefault()} onClick={e=>{if(e.detail===0)scroll()}}>
      {busy?<LoaderCircle/>:stopReason?<Check/>:<><Scan/><ChevronsDown/></>}
    </button>}
    <Tool label="Извлечь текст" act={openText}><ScanText/></Tool>
    <Tool label="Обрезать или рисовать" act={edit}><span className="cropPen"><Crop/><Pencil/></span></Tool>
    {picture.saved?<Tool label="Добавить метку" act={()=>show('tag')}><Hash/></Tool>:
      <Tool label="Сохранить как" act={()=>run('export')}><Download/></Tool>}
    <Tool label="Поделиться" act={()=>show('share')}><Share2/></Tool>
    {picture.saved&&<Tool label="Удалить снимок" act={()=>show('trash')}><Trash2/></Tool>}
   </div>
   {(stopReason||!picture.saved)&&<small role="status">{stopReason||'Снимок только в буфере обмена'}</small>}
   {errorText}
 </main>;
 if(view==='preview'||view==='edit')return <main className="shotUI editor">
   <header><Tool label="Закрыть" act={back}><X/></Tool>
    {view==='edit'?<>
      <Tool label="Отменить правку" disabled={busy||!actions.length} act={()=>!drag.current&&change('undo')}><Undo2/></Tool>
      <Tool label="Повторить правку" disabled={busy||!future.length} act={()=>!drag.current&&change('redo')}><Redo2/></Tool>
     <TouchButton disabled={busy} onClick={async()=>{if(drag.current)return;if(actions.length)await complete();else back()}}>Готово</TouchButton>
    </>:<Tool label="Поделиться" act={()=>show('share')}><Share2/></Tool>}
   </header>
   {view==='preview'?<div className={'previewScroll'+(zoom?' zoomed':'')}>
    <img className="fullShot" src={picture.url} alt="Снимок экрана" draggable="false" onClick={()=>zoomToWidth(!zoom)}/></div>:<>
    <div className="shotViewport" {...magnifier.bind}>
      <div className="drawArea" ref={magnifier.image}>
        <img ref={original} alt="" draggable="false" src={picture.url} onLoad={draw}/>
        <canvas ref={canvas} {...handlers}/>{selection}
      </div>
    </div>
    {magnifier.magnified&&<div className="fitShot"><Tool label="Вписать снимок" act={magnifier.reset}><Minimize2/></Tool></div>}
    {options&&<div className="shotWidth">
      <span><i style={{background:tool==='erase'?'white':color,width:sizes[tool],height:sizes[tool]}}/></span>
      <input type="range" aria-label={tool==='erase'?'Размер ластика':'Толщина линии'} min={tool==='erase'?8:1}
        max={tool==='erase'?48:18} value={sizes[tool]} onChange={e=>resize({...sizes,[tool]:+e.target.value})}/>
      <output>{sizes[tool]}</output>
      <Tool label="Готово" act={()=>tune(false)}><Check/></Tool>
    </div>}
   </>}
   <footer className="shotTools">
     {view==='edit'?<>
       <Tool label="Обрезка" chosen={tool==='crop'} act={()=>choose('crop')}><Crop/></Tool>
       <Tool label="Карандаш" chosen={tool==='ink'} act={()=>choose('ink')}><Pencil/></Tool>
       <Tool label="Ластик" chosen={tool==='erase'} act={()=>choose('erase')}><Eraser/></Tool>
       {['#ff495c','#ffc933','#47b7ff','#fff','#111'].map((c,i)=><TouchButton key={c} aria-label={['Красный','Жёлтый','Голубой','Белый','Чёрный'][i]} onClick={()=>{paint(c);setTool('ink');tune(false)}}><i style={{background:c}}>{tool==='ink'&&color===c&&<Check size={16} color={i===4?'white':'black'}/>}</i></TouchButton>)}
     </>:<>
       <Tool label="Извлечь текст" act={openText}><ScanText/></Tool>
       <Tool label="Изменить" act={edit}><Pencil/></Tool>
       <Tool label="Копировать" act={()=>run('copy')}><Copy/></Tool>
       <Tool label="Сохранить как" act={()=>run('export')}><Download/></Tool>
     </>}
   </footer>{errorText}
 </main>;
 return <main className="shotUI sheetShot">
  <div className="shotSheet">
   <header>{view==='tag'?'Добавить метку':view==='trash'?'Переместить снимок в корзину?':'Поделиться'}<Tool label="Закрыть" act={back}><X/></Tool></header>
   {view==='tag'?<form onSubmit={e=>{e.preventDefault();run('tag',tag)}}><span>#</span><input autoFocus aria-label="Метка" maxLength={40} value={tag} onChange={e=>setTag(e.target.value)}/><button disabled={!tag.trim()||busy}><Check/></button></form>:
    view==='trash'?<div><button onClick={back}>Отмена</button><button className="trashShot" onClick={()=>run('trash')}>В корзину</button></div>:
    <div>{picture.saved&&<button disabled={busy} onClick={()=>run('share')}><Share2/>Приложения</button>}
    <button onClick={()=>run('copy')}><Copy/>Копировать</button>
    <button onClick={()=>run('export')}><Download/>Сохранить как</button></div>}
   {errorText}
  </div>
 </main>
}