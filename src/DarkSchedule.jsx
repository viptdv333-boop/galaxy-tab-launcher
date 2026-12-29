import {clock} from './clock.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Check,LocateFixed,Moon,Sun} from 'lucide-react';
import {Wheel} from './QuietPage';
import {clockLabel} from './quiet.mjs';
import './dark-schedule.css';

const api=window.androidShell;
const format=ms=>ms?clock(new Date(ms)):'—';
const titles={start:'Время начала',end:'Время окончания'};
export function TimePicker({value,confirm,cancel}){
  const [h,hour]=useState(Math.floor(value/60)),[m,minute]=useState(value%60),timer=useRef();
  return <section className="nightPicker">
    <div ref={timer}>
      <Wheel label="Часы" count={24} value={h} change={hour}/><b>:</b>
      <Wheel label="Минуты" count={60} value={m} change={minute}/>
    </div>
    <footer><button onClick={cancel}>Отмена</button><button onClick={()=>{
      const [a,b]=Array.from(timer.current.querySelectorAll('.quietWheel'),n=>Math.round(n.scrollTop/44));
      confirm(60*a+b);
    }}>Готово</button></footer>
  </section>;
}
export default function DarkSchedule({back,question,ask,tell,system}){
  const [draft,set]=useState(),[pending,busy]=useState(''),[error,fail]=useState(false);
  const alive=useRef(false);
  const read=()=>api.preferences('darkSchedule').then(v=>set(typeof v?.enabled==='boolean'?v:null)).catch(()=>set(null));
  useEffect(()=>{alive.current=true;read();return ()=>{alive.current=false}},[]);
  const patch=changes=>set(p=>({...p,override:null,fail:false,...changes}));
  const which=question?.clock;
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{titles[which]||'Настройки тёмной темы'}</header>;
  if(!draft)return <>{header}{draft===null?<section><button className="prefRow" onClick={read}>Повторить загрузку</button></section>:<p>Загрузка…</p>}</>;
  if(which)return <>{header}<TimePicker key={which} value={draft[which]} cancel={back} confirm={n=>{
    if(n===draft[which==='start'?'end':'start'])return tell('Выберите разное время начала и окончания');
    if(n!==draft[which])patch({[which]:n});ask(null);
  }}/></>;
  const {enabled,mode,point,span}=draft;
  const solar=mode==='sun';
  const toggle=()=>{if(!pending)patch({enabled:!enabled})};
  async function locate(){
    busy('location');fail(false);
    const value=await api.preferences('darkSchedule','locate').catch(()=>null);
    if(!alive.current)return;
    if(value?.point)patch({point:value.point,span:value.span});
    else fail(true);
    busy('');
  }
  async function save(){
    busy('save');
    const {start,end}=draft;
    const result=await api.preferences('darkSchedule',{enabled,start,end,mode,point}).catch(()=>null);
    if(!alive.current)return;
    busy('');
    if(typeof result?.enabled!=='boolean')tell('Не удалось сохранить расписание');
    else back();
  }
  return <>{header}<div className="nightPrefs">
    <section className="prefLine nightSwitch" data-on={enabled}>
      <button className="prefRow" disabled={!!pending} onClick={toggle}>Включение по расписанию</button>
      <button role="switch" aria-label="Включение по расписанию" aria-checked={enabled} disabled={!!pending} onClick={toggle}><i/></button>
    </section>
    {enabled&&<section>
      <div role="radiogroup" aria-label="Расписание">
        {[['sun','От заката до рассвета'],['custom','Пользовательское расписание']].map(([id,title])=>
          <button key={id} className="prefRow" role="radio" data-mode={id} aria-checked={mode===id}
            disabled={!!pending} onClick={()=>{if(mode!==id)patch({mode:id})}}>
            <i>{mode===id&&<Check size={15} strokeWidth={3}/>}</i>{title}
          </button>)}
      </div>
      {!solar?Object.entries(titles).map(([id,title])=><button key={id} className="prefRow" data-clock={id}
        disabled={!!pending} onClick={()=>ask({clock:id})}><span>{title}
        <small>{clockLabel(draft[id])}{id==='end'&&draft.end<draft.start?' · на следующий день':''}</small></span><ChevronRight size={17}/></button>):
      <div className="solarOptions">
        {point&&span&&<div className="solarTimes">{span.polar?(span.polar==='dark'?'Полярная ночь':'Полярный день'):
          <><span><Moon/>Закат <b>{format(span.set)}</b></span><span><Sun/>Восход <b>{format(span.rise)}</b></span></>}</div>}
        <p>Для расчёта используется примерное местоположение из Windows. Оно хранится на этом ПК. После переезда обновите его вручную.</p>
        <button className="prefRow" data-locate disabled={!!pending} onClick={locate}><LocateFixed size={20}/>
          {pending==='location'?'Определение…':point?'Обновить местоположение':'Определить местоположение'}</button>
        {error&&<><p role="alert">Не удалось определить местоположение. Проверьте доступ в Windows или задайте время вручную.</p>
          <button className="prefRow" onClick={()=>system('location')}>Геоданные Windows<ChevronRight size={18}/></button></>}
      </div>}
    </section>}
    {draft.fail&&<p role="alert">Windows не удалось применить последнюю смену темы.</p>}
    <p>{enabled?'Оболочка и Windows будут менять тему по расписанию. Ручной выбор действует до следующей смены.':'Выбирайте светлую или тёмную тему вручную в быстрой панели.'}</p>
    <footer><button onClick={back} disabled={pending==='save'}>Отмена</button>
      <button data-save-theme disabled={!!pending||enabled&&solar&&!point} onClick={save}>Готово</button>
    </footer>
  </div></>;
}
