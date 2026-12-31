import {formatLocale} from './locale-format.mjs';
import React,{createContext,useContext,useState,useEffect} from 'react';
import {Grid3X3,Bell,EyeOff,AlarmClock,Battery,CalendarDays,Search,ChevronLeft,Plus,Minus,Check,X,ChevronRight,Columns2,PanelRight,FolderPlus,Trash2,LayoutGrid,LockKeyhole,SunMoon,Layers,Type,Clock3,ChevronUp,ChevronDown,PanelBottom} from 'lucide-react';
import {HoldButton} from './PanelTools';
import {suppressRelease} from './usePanelSwipe';
import './widgets.css';

const catalog={
  clock:['Цифровые часы',AlarmClock,2,1],
  face:['Стрелочные часы',Clock3,1,1],
  calendar:['Календарь',CalendarDays,2,2],
  battery:['Батарея',Battery,1,1],
  search:['Поиск приложений',Search,2,1]
};
export const Live=createContext({});
export function useDeviceTime(enabled){
  const [now,setNow]=useState(new Date()),[state,set]=useState({});
  useEffect(()=>{
    if(!enabled)return;
    let ticker,live=true,powerTimer,reading=false;
    const power=()=>{
      if(!live||document.hidden||reading)return;
      reading=true;
      const request=window.androidShell?.getOsState();
      if(!request){reading=false;return;}
      request.then(s=>{if(live&&s)set(previous=>
        Object.keys(s).every(key=>previous[key]===s[key])?previous:{...previous,...s})})
        .catch(()=>{}).finally(()=>{reading=false});
    };
    const tick=()=>{
      clearTimeout(ticker);
      if(document.hidden)return;
      setNow(new Date());
      power();
      ticker=setTimeout(tick,60025-Date.now()%60000);
    };
    tick();powerTimer=setInterval(power,5000);document.addEventListener('visibilitychange',tick);
    return ()=>{live=false;clearTimeout(ticker);clearInterval(powerTimer);document.removeEventListener('visibilitychange',tick)};
  },[enabled]);
  return {now,state};
}
export const widgetName=w=>catalog[w.stack[w.active]||w.stack[0]]?.[0]||'Виджет';
export function stepWidget(w,by){
  return {...w,active:((w.active||0)+by+w.stack.length)%w.stack.length};
}
function Contents({type}){
  const {now,state}=useContext(Live);
  if(type==='battery'){
    const pct=state.batteryPercent;
    return <div className="charge"><span style={{'--fill':(pct||0)+'%'}}><b>{pct==null?<Battery/>:pct+'%'}</b></span><small>{state.acConnected?'От сети':pct==null?'Питание':'Батарея'}</small></div>;
  }
  if(type==='search')return <div className="findApps"><Search/><span>Найти приложение</span></div>;
  if(type==='face')return <svg className="dial" viewBox="-50 -50 100 100">
    {Array.from({length:12},(_,i)=><path key={i} transform={'rotate('+i*30+')'} d="M0 -43v4" stroke="currentColor" strokeWidth="2"/>)}
    <path transform={'rotate('+(now.getHours()*30+now.getMinutes()/2)+')'} d="M0 4V-23" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/>
    <path transform={'rotate('+now.getMinutes()*6+')'} d="M0 5V-34" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    <circle r="3" fill="#ff7359"/></svg>;
  if(type==='calendar'){
    const y=now.getFullYear(),m=now.getMonth(),offset=(new Date(y,m,1).getDay()+6)%7;
    return <div className="month"><b>{now.toLocaleDateString(formatLocale(),{month:'long'})}</b>
      <span>{Array.from('ПВСЧПСВ',(d,i)=><small key={i}>{d}</small>)}
        {Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=><i key={i} style={i?null:{gridColumnStart:offset+1}} className={i+1===now.getDate()?'today':''}>{i+1}</i>)}</span></div>;
  }
  return <div className="digits"><b>{now.toLocaleTimeString(formatLocale(),{hour:'2-digit',minute:'2-digit'})}</b>
    <small>{now.toLocaleDateString(formatLocale(),{weekday:'short',day:'numeric',month:'short'})}</small></div>;
}
export function WidgetFace({w}){
  return <span className={'wFace '+(w.clear?'wClear':'')}>
    <Contents type={w.stack[w.active]||w.stack[0]}/>
    {w.stack.length>1&&<span className="wDots">{w.stack.map((key,i)=><i key={key} className={i===(w.active||0)?'on':''}/>)}</span>}
  </span>;
}
export function Widget({w,hold,activate,label,Carousel}){
  return <HoldButton touchRelease className="wTile" aria-label={widgetName(w)} hold={hold} click={()=>activate(w.stack[w.active]||w.stack[0])}>
    {Carousel&&w.stack.length>1?<Carousel kind="widgetPages" index={w.active||0} count={w.stack.length}
      render={i=><WidgetFace w={{...w,active:i}}/>}/>:<WidgetFace w={w}/>}
    {label&&<span className="label wLabel">{widgetName(w)}</span>}
  </HoldButton>;
}
export function WidgetLibrary({current,back,accept}){
  const [warning,warn]=useState(''),preview=React.useRef(null);
  const [q,set]=useState(''),[chosen,pick]=useState('');
  React.useLayoutEffect(()=>{preview.current?.scrollIntoView?.({block:'nearest'});},[chosen,warning,q]);
  const items=Object.entries(catalog).filter(([key,[name]])=>!current?.stack.includes(key)&&name.toLowerCase().includes(q.trim().toLowerCase()));
  return <section className="wLibrary glass" role="dialog" aria-label="Виджеты">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>{current?'Добавить в стопку':'Виджеты'}</strong></header>
    <label><Search size={19}/><input type="search" placeholder="Искать виджеты" value={q} onChange={e=>set(e.target.value)}/></label>
    <div className="wChoices">
      {items.map(([key,[name,Glyph,width,height]])=><article key={key}>
        <button data-widget={key} aria-expanded={chosen===key} onClick={()=>{warn('');pick(chosen===key?'':key)}}>
          <Glyph/>{name}<small>{current?.width||width} × {current?.height||height}</small>{chosen===key?<ChevronUp/>:<ChevronDown/>}
        </button>
        {chosen===key&&<div className="wPreview" ref={preview}><div style={{width:120*(current?.width||width),height:100*(current?.height||height)}}><WidgetFace w={{stack:[key]}}/></div>
          {warning&&<p role="alert">{warning}</p>}
          <button className="wAdd" onClick={()=>warn(accept(current?{...current,stack:[...current.stack,key],active:current.stack.length}:{id:'widget:'+crypto.randomUUID(),stack:[key],active:0,width,height})||'')}>Добавить</button>
        </div>}
      </article>)}
      {!items.length&&<p>Нет доступных виджетов</p>}
    </div>
  </section>;
}
export function WidgetMenu({w,update,library,edit,removeAll}){
  const active=w.active||0;
  return <>
    <strong>{widgetName(w)}</strong>
    {['width','height'].map((axis,i)=><div className="wAdjust" key={axis}>
      <span>{i?'Высота':'Ширина'}</span>
      {[-1,0,1].map(d=>d?<button key={d} aria-label={(d>0?'Увеличить ':'Уменьшить ')+(i?'высоту':'ширину')} disabled={w[axis]+d<1||w[axis]+d>(i?2:3)} onClick={()=>update({...w,[axis]:w[axis]+d},true)}>{d>0?<Plus/>:<Minus/>}</button>:<b key={d}>{w[axis]}</b>)}
    </div>)}
    <button onClick={()=>update({...w,clear:!w.clear})}><SunMoon/>{w.clear?'Вернуть фон':'Прозрачный фон'}</button>
    {w.stack.length>1?<><button data-edit-stack onClick={edit}><Layers/>Изменить стопку</button>
      <button data-clear-stack onClick={removeAll}><Trash2/>Удалить всё</button></>:<button onClick={library}><Plus/>Создать стопку</button>}
    <button onClick={()=>update({...w,stack:w.stack.filter((_,i)=>i!==active),active:0})}><Trash2/>{w.stack.length>1?'Убрать из стопки':'Удалить виджет'}</button>
  </>;
}
export function Selection({only,selection,cancel,group,remove,create,children}){
  const n=selection.length;
  return <nav className="batchBar selectHint glass">
    <button onClick={cancel} aria-label="Отменить выбор"><X/></button>
    <strong>Выбрано · {n}</strong>
    {children}
    <button disabled={n<2} onClick={group}><FolderPlus/>Создать папку</button>
    <button onClick={create}><Plus/>На новый экран</button>
    {!only&&<button onClick={remove}><Trash2/>Убрать</button>}
  </nav>;
}
export function DesktopSettings({only,appearance,back,grid,edge,hideApps}){
  const {prefs,change}=appearance;
  return <section className="wLibrary glass homePrefs" role="dialog" aria-label="Настройки главного экрана">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Настройки главного экрана</strong></header>
    <button className="chooseLayout" data-home-layout onClick={()=>grid('homeMode')}><LayoutGrid/><span>Макет главного экрана<small>{only?'Только главный экран':'Главный экран и экран приложений'}</small></span><ChevronRight/></button>
    {(only?['home']:['home','drawer']).map(k=><button key={k} onClick={()=>grid(k)}><LayoutGrid/>{k==='home'?'Сетка рабочего стола':'Сетка приложений'}<small>{prefs[k+'Cols']} × {prefs[k+'Rows']}</small><ChevronRight/></button>)}
    <button onClick={()=>grid('folder')}><LayoutGrid/>Сетка папок<small>{prefs.folderCols} × 4</small><ChevronRight/></button>
    <button className="openHideApps" onClick={hideApps}><EyeOff/>Скрыть приложения на главном экране и экране приложений<ChevronRight style={{marginLeft:'auto'}}/></button>
    {window.androidShell?.multiWindow&&<button onClick={()=>grid('multi')}><Columns2/>Многооконный режим<ChevronRight style={{marginLeft:'auto'}}/></button>}
    <button onClick={()=>grid('nav')}><PanelBottom/>Панель навигации<ChevronRight style={{marginLeft:'auto'}}/></button>
    {edge&&<button onClick={edge}><PanelRight/>Панель Edge<ChevronRight style={{marginLeft:'auto'}}/></button>}
    {[['locked','Закрепить расположение',LockKeyhole],['autoAdd','Новые приложения на главном экране',Plus],['appsButton','Кнопка «Все приложения» на главном экране',Grid3X3],['homeFinder','Поиск на главном экране',Search],['pullNotices','Свайп вниз для панели уведомлений',Bell],['labels','Подписи приложений',Check],['widgetLabels','Подписи виджетов',Type]].filter(([key])=>!only||key!=='autoAdd').map(([key,name,Glyph])=>
      <button key={key} data-pref={key} role="switch" aria-checked={prefs[key]} onClick={()=>change({[key]:!prefs[key]})}><Glyph/>{name}<i/></button>)}
  </section>;
}

export function StackEditor({w,back,change,add,confirm}){
  const track=React.useRef(null),finger=React.useRef(null);
  const [index,setIndex]=useState(w.active||0);
  const canAdd=w.stack.length<Object.keys(catalog).length;
  const size=w.stack.length+Number(canAdd);
  function go(i,smooth=true){
    const rail=track.current;
    if(!rail)return;
    i=Math.max(0,Math.min(size-1,i));
    const before=rail.scrollLeft;
    rail.scrollLeft=i*rail.clientWidth;
    const delta=rail.scrollLeft-before;
    for(const card of rail.children){
      card.getAnimations().forEach(anim=>anim.cancel());
      if(smooth&&delta)card.animate([{transform:'translateX('+delta+'px)'},{transform:'translateX(0)'}],
        {duration:210,easing:'cubic-bezier(.2,.75,.23,1)'});
    }
    setIndex(i);
  }
  React.useLayoutEffect(()=>{go(w.active||0,false)},[w.stack.length]);
  useEffect(()=>{
    const resize=()=>{if(track.current)track.current.scrollLeft=index*track.current.clientWidth;};
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[index]);
  const finish=(e,cancel)=>{
    const start=finger.current;
    if(!start||start.id!==e.pointerId)return;
    finger.current=null;
    const x=e.clientX-start.x,y=e.clientY-start.y;
    if(!start.drag){
      if(cancel||e.pointerType!=='touch'||!start.button)return;
      suppressRelease();
      const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('button');
      if(hit!==start.button||Math.hypot(x,y)>10)return;
      if(hit.dataset.minus&&hit.dataset.minus===w.stack[index])remove(index);
      else if(hit.classList.contains('stackPlus')&&index===w.stack.length)add();
      return;
    }
    suppressRelease();
    const advance=!cancel&&Math.abs(x)>Math.abs(y)&&Math.abs(x)>Math.min(60,track.current.clientWidth*.17);
    go(advance?index-Math.sign(x):index);
  };
  const remove=i=>{
    const stack=w.stack.filter((_,n)=>i!==n);
    const current=stack.indexOf(w.stack[w.active||0]);
    change({...w,stack,active:current>=0?current:Math.min(i,stack.length-1)});
  };
  if(confirm)return <section className="stackConfirm glass" role="alertdialog" aria-label="Удалить все виджеты из стопки?">
    <strong>Удалить все виджеты из стопки?</strong>
    <p>Стопка исчезнет с главного экрана.</p>
    <footer><button onClick={back}>Отмена</button><button data-confirm-clear onClick={()=>change({...w,stack:[]})}>Удалить</button></footer>
  </section>;
  return <section className="stackEditor" role="dialog" aria-label="Изменить стопку">
    <header>Изменить стопку</header>
    <div className="stackRail" ref={track}
      onPointerDown={e=>{
        if(e.button===0&&e.isPrimary)finger.current={id:e.pointerId,x:e.clientX,y:e.clientY,button:e.target.closest('button')};
      }}
      onPointerMove={e=>{
        const start=finger.current,rail=e.currentTarget;
        if(!start||start.id!==e.pointerId)return;
        const dx=e.clientX-start.x;
        if(!start.drag&&Math.abs(dx)<10)return;
        if(!start.drag){start.drag=true;rail.setPointerCapture(e.pointerId);for(const c of rail.children)c.getAnimations().forEach(a=>a.cancel())}
        rail.scrollLeft=index*rail.clientWidth-dx;
      }}
      onPointerUp={e=>finish(e,false)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>{
        if(e.target===e.currentTarget)finish(e,true);
      }}>
      {w.stack.map((key,i)=><article key={key}>
        <div className="stackPreview" style={{'--ratio':w.width/w.height}}>
          <WidgetFace w={{...w,stack:[key],active:0}}/>
          <button data-minus={key} aria-label={'Убрать из стопки · '+catalog[key][0]} onClick={()=>remove(i)}><Minus size={22} strokeWidth={3}/></button>
        </div>
        <strong>{catalog[key][0]}</strong>
      </article>)}
      {canAdd&&<article><button className="stackPlus" onClick={add} aria-label="Добавить в стопку"><Plus size={42}/></button><strong>Добавить</strong></article>}
    </div>
    <nav>{Array.from({length:size},(_,i)=><button key={i} aria-label={'Страница '+(i+1)} aria-current={index===i} onClick={()=>go(i)}><i/></button>)}</nav>
    <button className="stackDone" onClick={back}>Готово</button>
  </section>;
}
