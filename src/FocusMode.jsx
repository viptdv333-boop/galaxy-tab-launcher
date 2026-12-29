import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ArrowUpRight,Plus,Minus,Pause,Play,SkipForward,Search,X,Timer,Coffee} from 'lucide-react';
import {AppMark} from './Organize';
import {dismissKeys} from './TouchKeyboard';
import './focus-mode.css';

const api=window.androidShell;
const read=op=>api.preferences('focusMode',{op}).catch(()=>null);
const sender=({revision,current:c},op,patch)=>({revision,op,id:c?.id||null,step:c?.step??null,patch});
const label=c=>c?.paused?'Пауза':c?.phase==='rest'?'Перерыв':'Фокусировка';
const time=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
const description=n=>[n>=60?Math.floor(n/60)+' ч':'',n%60?n%60+' мин':''].filter(Boolean).join(' ');
function useLeft(c){
  const [,render]=useState(0);
  useEffect(()=>{
    if(!c?.until)return;
    const timer=setInterval(()=>render(v=>v+1),1000);
    return ()=>clearInterval(timer);
  },[c?.until]);
  return !c?0:Math.max(0,Math.ceil((c.paused?c.left:Math.min(c.length,c.until-Date.now()))/1000));
}
export function FocusHint({state,settings}){
  const c=state?.current,seconds=useLeft(c);
  const act=c?.paused?'resume':c?.phase==='rest'?'skip':'pause';
  async function run(){
    const r=await api.focusCommand(sender(state,act)).catch(()=>null);
    if(!r||r.error)settings('focus');
  }
  if(!c)return null;
  return <div className="sessionHint">
    <button onClick={()=>settings('focus')}>{c.phase==='rest'?<Coffee size={21}/>:<Timer size={21}/>}<span>{label(c)}</span>{time(seconds)}</button>
    <button aria-label={act==='pause'?'Пауза':act==='resume'?'Продолжить':'Пропустить перерыв'} onClick={run}>
      {act==='pause'?<Pause size={19}/>:act==='resume'?<Play size={19}/>:<SkipForward size={19}/>}</button>
  </div>;
}
function Switch({name,value,onClick,note}){
  return <div className="prefLine"><button className="sessionSwitch" role="switch" aria-label={name} aria-checked={value} onClick={onClick}>
    <span>{name}{note&&<small>{note}</small>}</span><i/></button></div>;
}
function SelectApps({allowed,save}){
  const [apps,set]=useState(),[query,search]=useState(''),input=useRef();
  useEffect(()=>{let alive=true;read('apps').then(r=>{if(alive)set(r||[])});return ()=>{alive=false}},[]);
  const list=apps?.filter(a=>a.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <p>Уведомления этих приложений останутся видны, если другие режимы их не скрывают.</p>
    <label className="sessionSearch"><Search size={18}/><input ref={input} type="search" value={query} aria-label="Найти приложение" placeholder="Поиск"
      onChange={e=>search(e.target.value)}/>{query&&<button aria-label="Очистить поиск" onClick={()=>{search('');input.current?.focus()}}><X size={18}/></button>}</label>
    {!!allowed.length&&<button className="sessionReset" onClick={()=>save({allowed:[]})}>Снять выделение ({allowed.length})</button>}
    <section>{list?.map(a=>{
      const checked=allowed.includes(a.key);
      return <div key={a.key} className="prefLine"><button role="switch" aria-checked={checked} className="sessionSwitch" aria-label={a.name}
        onClick={()=>save({allowed:checked?allowed.filter(k=>k!==a.key):[...allowed,a.key]})}>
        <AppMark item={a}/><span>{a.name}</span><i/></button></div>;
    })}</section>
    {!list?.length&&<p>{apps?'Нет подходящих приложений':'Загрузка…'}</p>}
  </>;
}
export default function FocusMode({back,system,scroll,tell}){
  const [data,set]=useState(),[native,status]=useState(),[error,warn]=useState(''),[busy,wait]=useState(false);
  const [sub,page]=useState(false),[draft,preview]=useState(null);
  const position=useRef(0),lock=useRef(false),live=useRef(false);
  const c=data?.current,p=data?.prefs,seconds=useLeft(c),minutes=draft??p?.minutes;
  const receive=next=>set(old=>old&&next&&old.revision>next.revision?old:next);
  useEffect(()=>{
    live.current=true;
    const refresh=()=>{
      read('read').then(r=>{if(live.current&&r?.prefs)receive(r);else if(live.current&&!r?.prefs)warn('Не удалось прочитать настройки сеанса.')});
      read('system').then(r=>{if(live.current)status(r||'unavailable')});
    };
    refresh();window.addEventListener('focus',refresh);
    const stop=api.listen(e=>{
      if(!e?.focusMode)return;
      receive(e.focusMode);
      if(e.focusDone)tell('Сеанс фокусировки завершён');
    });
    return ()=>{live.current=false;stop();window.removeEventListener('focus',refresh)};
  },[]);
  useEffect(()=>{
    function leave(e){if(sub){page(false);e.preventDefault()}}
    window.addEventListener('focus-mode-back',leave);
    return ()=>window.removeEventListener('focus-mode-back',leave);
  },[sub]);
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=sub?0:position.current},[sub]);
  useLayoutEffect(()=>{
    if(!sub&&scroll.current){position.current=0;scroll.current.scrollTop=0}
  },[c?.id,c?.step]);
  async function send(op,patch){
    if(lock.current||!data)return;
    lock.current=true;wait(true);warn('');
    const r=await api.preferences('focusMode',sender(data,op,patch)).catch(()=>null);
    lock.current=false;
    if(!live.current)return;
    wait(false);preview(null);
    if(r?.prefs)receive(r);
    if(!r?.prefs||r.error)warn(r?.error==='stale'?'Сеанс изменился. Проверьте таймер.':'Не удалось сохранить изменения.');
  }
  const patch=values=>send('prefs',values);
  const extras=p?.breaks?Math.floor((minutes-1)/25):0;
  const rest=c?.phase==='rest';
  return <><header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{sub?'Разрешённые приложения':'Фокусировка'}</header>
    <fieldset className="sessionPage" disabled={busy}>
      {error&&<p role="alert">{error}</p>}
      {!p?(!error&&<p>Загрузка…</p>):sub?<SelectApps allowed={p.allowed} save={patch}/>:<>
        <section className="sessionTime">
          {c?<div className="sessionClock" style={{'--progress':(1-seconds*1000/c.length)*360+'deg'}}>
            <div><span>{label(c)}</span><strong role="timer">{time(seconds)}</strong>
              <small>{rest?'Далее · фокусировка':'Осталось '+description(Math.ceil((c.remaining-c.left+seconds*1000)/60000))}</small></div>
          </div>:<>
            <div className="sessionAmount">
              <button aria-label="Уменьшить время" disabled={minutes<=5} onClick={()=>patch({minutes:minutes-5})}><Minus/></button>
              <strong aria-live="polite">{description(minutes)}</strong>
              <button aria-label="Увеличить время" disabled={minutes>=240} onClick={()=>patch({minutes:minutes+5})}><Plus/></button>
            </div>
            <input type="range" aria-label="Время фокусировки" min="5" max="240" step="5" value={minutes} aria-valuetext={description(minutes)}
              onChange={e=>{const n=+e.target.value;preview(n);if(e.nativeEvent.type==='change')patch({minutes:n})}}
              onPointerUp={e=>patch({minutes:+e.currentTarget.value})} onPointerCancel={()=>preview(null)}
              onKeyUp={e=>{if(+e.currentTarget.value!==p.minutes)patch({minutes:+e.currentTarget.value})}}
              onBlur={e=>{if(!lock.current&&draft!==null)patch({minutes:+e.currentTarget.value})}}/>
            <div className="sessionPresets">{[15,25,45,60].map(n=><button key={n} data-min={n} aria-pressed={minutes===n}
              onClick={()=>patch({minutes:n})}>{n} мин</button>)}</div>
            <small>{extras?'С перерывами · '+description(minutes+extras*5):'Без перерывов'}</small>
          </>}
          <div className="sessionActions">
            {c&&<button data-session="end" onClick={()=>send('end')}>Завершить</button>}
            <button data-session={!c?'start':c.paused?'resume':'pause'} onClick={()=>send(!c?'start':c.paused?'resume':'pause')}>
              {!c?'Начать':c.paused?'Продолжить':'Пауза'}</button>
          </div>
          {rest&&<button data-session="skip" onClick={()=>send('skip')}>Пропустить перерыв</button>}
        </section>
        {!c&&<section><Switch name="Перерывы" note="5 минут после каждых 25 минут работы" value={p.breaks} onClick={()=>patch({breaks:!p.breaks})}/></section>}
        <h3>Скрывать во время работы</h3>
        <section>
          <Switch name="Значки в строке состояния" value={p.icons} onClick={()=>patch({icons:!p.icons})}/>
          <Switch name="Индикаторы приложений" value={p.badges} onClick={()=>patch({badges:!p.badges})}/>
          <Switch name="Карточки в шторке" value={p.panel} onClick={()=>patch({panel:!p.panel})}/>
          <div className="prefLine"><button className="prefRow" data-session="apps" onClick={()=>{dismissKeys();position.current=scroll.current.scrollTop;page(true)}}>
            <span>Разрешённые приложения<small>{p.allowed.length?'Выбрано · '+p.allowed.length:'Нет исключений'}</small></span><ChevronRight size={18}/></button></div>
        </section>
        <p>Пауза и перерывы возвращают обычный показ уведомлений. Звуки и баннеры Windows управляются отдельно.</p>
        <section><button className="prefRow" data-session="windows" onClick={()=>system('focus')}>
          <span>Фокусировка в Windows<small>{native==='active'?'Системный сеанс активен':native==='inactive'?'Системный сеанс не запущен':native?'Открыть системные параметры':'Проверка…'}</small></span><ArrowUpRight size={18}/></button></section>
      </>}
    </fieldset>
  </>;
}
