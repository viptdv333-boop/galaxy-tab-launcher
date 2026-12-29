import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,Check,ChevronRight,Scan,Square,Menu} from 'lucide-react';
import './taskbar.css';

const api=window.androidShell;
const durations=[2,3,5,10];
const length=n=>n+' '+(n<5?'секунды':'секунд');
export function TaskbarSettings({back,question,ask,tell}){
  const [prefs,update]=useState(),[busy,saving]=useState(false);
  const writing=useRef(false),alive=useRef(false);
  async function load(patch){
    if(writing.current)return;
    writing.current=true;saving(true);
    const value=await (patch?api.preferences('taskbar',patch):api.preferences('taskbar')).catch(()=>null);
    writing.current=false;
    if(!alive.current)return;
    saving(false);
    if(value&&typeof value.auto==='boolean')update(value);
    else if(patch)tell('Не удалось сохранить параметры панели задач.');
    else update(null);
  }
  useEffect(()=>{alive.current=true;load();return ()=>{alive.current=false}},[]);
  const timer=question?.dockTimer;
  const header=<header><button onClick={back} aria-label="Назад"><ChevronLeft/></button>{timer?'Время до скрытия':'Панель задач'}</header>;
  if(!prefs)return <>{header}{prefs===null?<section><button className="prefRow" onClick={()=>load()}>Повторить загрузку</button></section>:<p>Загрузка…</p>}</>;
  const radio=(key,value,label)=> <div className="prefLine" key={String(value)}>
    <button className="prefRow" role="radio" aria-checked={prefs[key]===value} disabled={busy} data-choice={value}
      onClick={()=>{if(timer)ask(null);if(prefs[key]!==value)load({key,value})}}>
      <i>{prefs[key]===value&&<Check size={15} strokeWidth={3}/>}</i>{label}
    </button>
  </div>;
  if(timer)return <div className="taskbarPage">{header}
    <section role="radiogroup" aria-label="Время до скрытия">{durations.map(n=>radio('seconds',n,length(n)))}</section>
  </div>;
  return <div className="taskbarPage">{header}
    <div className="taskbarDemo" data-auto={prefs.auto} aria-hidden="true">
      <div><span/><span/><span/><span/></div>
      <footer><div>{prefs.apps&&<><i/><i/><i/><i/></>}</div><Scan/><Menu/><Square/><ChevronLeft/></footer>
    </div>
    <h3>В приложениях</h3>
    <section role="radiogroup" aria-label="Стиль панели задач">
      {radio('auto',true,'Скрывать автоматически')}{radio('auto',false,'Всегда показывать')}
    </section>
    {prefs.auto&&<><p>Коснитесь окна приложения или нижнего края экрана, чтобы показать панель. Смахните панель вниз, чтобы скрыть. Свайп вверх от нижнего края открывает главный экран, а свайп с удержанием открывает «Недавние».</p>
    <section><button className="prefRow" disabled={busy} data-delay onClick={()=>ask({dockTimer:true})}>
      <span>Время до скрытия<small>{length(prefs.seconds)}</small></span><ChevronRight size={18}/>
    </button></section></>}
    <section><div className="prefLine">
      <button className="prefRow" disabled={busy} onClick={()=>load({key:'apps',value:!prefs.apps})}>Показывать избранное</button>
      <button role="switch" disabled={busy} aria-checked={prefs.apps} aria-label="Показывать избранное" onClick={()=>load({key:'apps',value:!prefs.apps})}><i/></button>
    </div></section>
    <p>На главном экране панель видна всегда. Избранное отображается только на главном экране. Чтобы открыть эти настройки, удерживайте свободное место на панели.</p>
  </div>;
}
