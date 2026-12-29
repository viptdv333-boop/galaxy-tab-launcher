import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,Check,Hand,TimerReset} from 'lucide-react';
import {feedbackChoices,holdChoices,validTiming,receiveTiming} from './touchTiming.mjs';
import './touch-timing.css';

const seconds=ms=>(ms/1000).toLocaleString(formatLocale(),{maximumFractionDigits:2})+' с';
const speeds=['Очень короткая','Короткая','Средняя','Длинная'];
const durations=['По умолчанию','10 секунд','30 секунд','1 минута','2 минуты'];
function Measure({busy,save,cancel}){
  const finger=useRef(null),[sample,set]=useState(0),[holding,mark]=useState(false);
  const down=e=>{
    if(busy||finger.current||e.button!==0||e.isPrimary===false)return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current={id:e.pointerId,start:e.timeStamp};
    mark(true);set(0);
  };
  const finish=e=>{
    const p=finger.current;
    if(!p||p.id!==e.pointerId)return;
    finger.current=null;mark(false);
    if(e.type==='pointerup')set(Math.min(5000,Math.max(10,Math.round((e.timeStamp-p.start)/10)*10)));
  };
  return <div className="measureHold">
    <p>Удерживайте круг столько, сколько вам удобно, затем отпустите. Можно повторить замер.</p>
    <button className="holdPad" aria-label="Измерить время удержания" data-running={holding}
      onContextMenu={e=>e.preventDefault()} onPointerDown={down} onPointerUp={finish}
      onLostPointerCapture={finish} onPointerCancel={finish} disabled={busy}>
      {holding?<Hand size={38}/>:sample?<TimerReset size={32}/>:<Hand size={38}/>}
      <strong aria-live="polite">{holding?'Отпустите':sample?seconds(sample):'Удерживайте'}</strong>
    </button>
    <p>{sample>0&&sample<200?'Слишком быстро. Удерживайте круг хотя бы 0,2 с.':'От 0,2 до 5 секунд'}</p>
    <div className="measureActions">
      <button disabled={busy} onClick={cancel}>Отмена</button>
      <button disabled={busy||holding||sample<200} onClick={()=>save('custom',sample)}>Сохранить</button>
    </div>
  </div>;
}

export function TouchTiming({detail,back,question,ask,tell,scroll}){
  const [prefs,set]=useState(),[busy,working]=useState(false),pending=useRef(false),active=useRef(false);
  const feedback=detail==='actionTime',measuring=!feedback&&question?.measure;
  useEffect(()=>{
    active.current=true;
    return ()=>{active.current=false};
  },[]);
  useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[measuring,detail]);
  async function load(key,value){
    if(pending.current)return;
    pending.current=true;working(true);
    const api=window.androidShell;
    const request=key?api.preferences('touchTiming',{key,value}):api.preferences('touchTiming');
    const data=await request.catch(()=>null);
    pending.current=false;
    if(validTiming(data))receiveTiming(data);
    if(!active.current)return;
    working(false);
    if(validTiming(data)){
      set(data);
      if(key==='custom')ask(null);
    }else if(key)tell('Не удалось сохранить настройку');
    else set(null);
  }
  useEffect(()=>{load()},[]);
  const option=(key,value,label,hint,onClick)=>(
    <div className="prefLine" key={value}>
      <button className="prefRow" role="radio" aria-checked={prefs[key]===value} data-time={value}
        disabled={busy} onClick={onClick||(()=>load(key,value))}>
        <i>{prefs[key]===value&&<Check size={15} strokeWidth={3}/>}</i>
        <span>{label}{hint&&<small>{hint}</small>}</span>
      </button>
    </div>);
  const title=feedback?'Время на выполнение действия':measuring?'Своя задержка':'Задержка касания и удержания';
  return <>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{title}</header>
    <div className="taskbarPage touchTiming">
      {!prefs?prefs===null?<section><button className="prefRow" onClick={()=>load()}>Повторить загрузку</button></section>:<p>Загрузка…</p>:
       measuring?<Measure busy={busy} save={load} cancel={back}/>:<>
        <p>{feedback?'Как долго показывать временные сообщения оболочки, кнопку отмены и панель снимка экрана.':'Как долго удерживать палец, чтобы открыть меню или начать перемещение. Действует в оболочке, включая док и быстрые настройки.'}</p>
        <section role="radiogroup" aria-label={title}>
          {feedback?feedbackChoices.map((v,i)=>option('feedback',v,durations[i])):
            <>{holdChoices.map((v,i)=>option('hold',v,speeds[i],seconds(v)))}
              {option('hold','custom','Задать своё время',prefs.hold==='custom'?seconds(prefs.custom):null,()=>ask({measure:true}))}</>}
        </section>
      </>}
    </div>
  </>;
}
