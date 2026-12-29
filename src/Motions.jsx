import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,Hand} from 'lucide-react';
import {doubleTap} from './doubleTap.mjs';
import './motions.css';

const label='Двойное касание для выключения экрана';
export function Motions({back,tell}){
  const [enabled,set]=useState(),[busy,wait]=useState(false),[dark,preview]=useState(false);
  const taps=React.useMemo(doubleTap,[]),timer=useRef(),saving=useRef(false);
  const load=async change=>{
    if(saving.current)return;
    saving.current=true;wait(true);
    const api=window.androidShell;
    const state=await (change?api.preferences('motions',{key:'doubleTapOff',value:!enabled}):api.preferences('motions')).catch(()=>null);
    if(typeof state?.doubleTapOff==='boolean')set(state.doubleTapOff);
    else if(change)tell('Не удалось сохранить настройку жеста');
    else set(null);
    saving.current=false;wait(false);
  };
  useEffect(()=>{load(false);return ()=>clearTimeout(timer.current)},[]);
  const demo=()=>{
    clearTimeout(timer.current);preview(true);
    timer.current=setTimeout(()=>preview(false),950);
  };
  return <div className="motionsPage">
    <header><button onClick={back} aria-label="Назад"><ChevronLeft/></button>Движения и жесты</header>
    {enabled===undefined?<p>Загрузка…</p>:enabled===null?
      <section><button className="prefRow" disabled={busy} onClick={()=>load(false)}>Повторить загрузку</button></section>:<>
      <section><div className="prefLine">
        <button className="prefRow" disabled={busy} onClick={()=>load(true)}>{label}</button>
        <button role="switch" aria-label={label} aria-checked={enabled} disabled={busy} onClick={()=>load(true)}><i/></button>
      </div></section>
      <p>Дважды коснитесь свободного места на главном экране, чтобы погасить дисплей. Если подключено несколько экранов, погаснут все.</p>
      <button className="motionDemo" aria-label="Пример двойного касания" data-dark={dark}
        onPointerDown={e=>taps.begin(e,0)} onPointerMove={taps.move} onPointerCancel={taps.reset}
        onPointerUp={e=>{if(taps.end(e,0))demo()}} onClick={e=>{if(!e.detail)demo()}}>
        <i/><i/><i/><i/><Hand aria-hidden="true"/>
      </button>
      <p className="demoHint" aria-live="polite">{dark?'Жест распознан':'Попробуйте на картинке. Погаснет только она.'}</p>
    </>}
  </div>;
}
