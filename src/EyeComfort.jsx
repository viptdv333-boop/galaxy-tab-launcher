import React,{useEffect,useState,useRef,useLayoutEffect} from 'react';
import {ChevronLeft,ChevronRight,Check,ArrowUpRight,MapPin,Moon,Sun} from 'lucide-react';
import {clockLabel,clock} from './clock.mjs';
import {TimePicker} from './DarkSchedule';
import './eye-comfort.css';
const api=window.androidShell;
const schedules={always:'Всегда',sun:'От заката до рассвета',custom:'По времени'};
const captions={start:'Время начала',end:'Время окончания',schedule:'Расписание'};
function Choice({title,info,pick,selected,id,disabled}){
  return <button className="prefRow" role="radio" aria-checked={selected} disabled={disabled} data-eye={id} onClick={pick}>
    <i>{selected&&<Check size={14}/>}</i><span>{title}{info&&<small>{info}</small>}</span></button>;
}
function Switch({title,info,on,toggle,disabled}){
  return <section className="prefLine nightSwitch" data-on={on}>
    <button className="prefRow" disabled={disabled} onClick={toggle}><span>{title}{info&&<small>{info}</small>}</span></button>
    <button role="switch" aria-label={title} aria-checked={on} onClick={toggle} disabled={disabled}><i/></button>
  </section>;
}
export default function EyeComfort({back,question,ask,tell,system}){
  const [state,set]=useState(),[loading,busy]=useState(false),[denied,fail]=useState(false);
  const [drag,level]=useState(null);
  const alive=useRef(false),job=useRef(0),lock=useRef(false),desired=useRef(null),latest=useRef(null);
  const page=question?.eye,locationJob=useRef(null);
  useLayoutEffect(()=>{
    if(page!=='location'&&locationJob.current){
      locationJob.current=null;
      lock.current=false;busy(false);
    }
  },[page]);
  const read=async()=>{
    if(lock.current)return;
    const n=++job.current;
    const data=await api.preferences('comfort').catch(()=>null);
    if(!alive.current||n!==job.current)return;
    set(latest.current=data?.mode?data:null);
  };
  useEffect(()=>{
    alive.current=true;read();
    const off=api.listen(e=>{if(e?.comfortChanged)read()});
    window.addEventListener('focus',read);
    return ()=>{alive.current=false;off?.();window.removeEventListener('focus',read)};
  },[]);
  const update=async patch=>{
    if(lock.current||!latest.current)return false;
    job.current++;lock.current=true;busy(true);
    let ok=true;
    do{
      const next={...latest.current,...patch};
      if(desired.current!==null)next.strength=desired.current;
      desired.current=null;
      const result=await api.preferences('comfort',next).catch(()=>null);
      if(!result?.mode){ok=false;break}
      latest.current=result;
      if(alive.current)set(result);
      patch={};
    }while(desired.current!==null);
    lock.current=false;
    if(alive.current){
      level(null);busy(false);
      if(!ok){tell('Не удалось сохранить настройки');read()}
    }
    return ok;
  };
  const locate=async()=>{
    if(lock.current)return;
    const ticket=locationJob.current={};
    fail(false);lock.current=true;busy(true);
    const info=await api.preferences('darkSchedule','locate').catch(()=>null);
    if(!alive.current||ticket!==locationJob.current)return;
    locationJob.current=null;lock.current=false;
    busy(false);
    if(!info?.point)return fail(true);
    if(await update({mode:'sun',point:info.point}))ask(null);
  };
  const choose=async mode=>{
    if(mode==='sun'&&!state.point){ask({eye:'location'});return}
    if(await update({mode}))ask(null);
  };
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{captions[page]||'Комфорт для глаз'}</header>;
  if(!state)return <>{header}{state===null?<button className="prefRow" onClick={read}>Повторить загрузку</button>:<p>Загрузка…</p>}</>;
  if(page==='start'||page==='end')return <>{header}<TimePicker key={page} value={state[page]} cancel={back} confirm={async n=>{
    if(n===state[page==='start'?'end':'start'])return tell('Начало и окончание должны отличаться');
    if(await update({[page]:n}))ask(null);
  }}/></>;
  const {enabled,mode,adaptive,enhanced,active,level:current,manual,span,error}=state;
  const time=n=>n?clock(new Date(n)):'—';
  const status=error?'Фильтр недоступен':!enabled?'Выключено':active?'Включено':'Ожидание по расписанию';
  const hint=manual?'Вручную до '+time(manual.until):enabled&&span&&!span.polar?(active?'До ':'Включится в ')+time(span.next):'';
  return <div className="nightPrefs eyePrefs">
    {header}
    {page==='schedule'?<section role="radiogroup" aria-label="Расписание">
      {Object.entries(schedules).map(([key,title])=><Choice key={key} id={key} title={title} selected={mode===key} disabled={loading} pick={()=>choose(key)}/>)}
    </section>:page==='location'?<section className="solarOptions">
      <p>Для расчёта заката и рассвета потребуется примерное местоположение из Windows. Оно сохранится на этом ПК.</p>
      <button className="prefRow" disabled={loading} onClick={locate}><MapPin/>{loading?'Определение…':'Определить местоположение'}</button>
      {denied&&<><p role="alert">Местоположение недоступно. Разрешите доступ или выберите время вручную.</p>
        <button className="prefRow" onClick={()=>system('location')}>Геоданные Windows<ArrowUpRight/></button></>}
    </section>:<>
      <Switch title={status} on={enabled} info={hint} disabled={loading} toggle={()=>update({enabled:!enabled})}/>
      {error&&<section><p role="alert">{error==='occupied'||error==='conflict'?'Цветами экрана управляет другой фильтр. Отключите его для включения этого режима.':'Windows не подтвердила изменение цветов экрана.'}</p>
        <button className="prefRow" onClick={()=>update({})}>Повторить</button></section>}
      <section role="radiogroup" aria-label="Режим">
        <Choice id="adaptive" title="Адаптивный" info="Оттенок меняется в течение дня и становится теплее к вечеру." selected={adaptive} disabled={loading} pick={()=>update({adaptive:true})}/>
        <Choice id="manual" title="Пользовательский" selected={!adaptive} disabled={loading} pick={()=>update({adaptive:false})}/>
        {!adaptive&&<>
          <button className="prefRow" data-eye="schedule" onClick={()=>ask({eye:'schedule'})}><span>Расписание<small>{schedules[mode]}</small></span><ChevronRight size={17}/></button>
          {mode==='custom'&&['start','end'].map(k=><button key={k} className="prefRow" data-clock={k} onClick={()=>ask({eye:k})}>
            <span>{captions[k]}<small>{clockLabel(state[k])}{k==='end'&&state.end<state.start?' · на следующий день':''}</small></span><ChevronRight size={17}/></button>)}
          {mode==='sun'&&span&&<div className="solarOptions">
            <div className="solarTimes">{span.polar?(span.polar==='dark'?'Полярная ночь':'Полярный день'):<>
              <span><Moon/>Закат {time(span.set)}</span><span><Sun/>Восход {time(span.rise)}</span></>}</div>
            <button className="prefRow" onClick={()=>ask({eye:'location'})}><MapPin size={19}/>Обновить местоположение</button>
          </div>}
        </>}
      </section>
      <section><label className="prefRange eyeRange">Цветовая температура<span>{drag??current}%</span>
        <input type="range" min="0" max="100" value={drag??current} aria-label="Цветовая температура" disabled={adaptive}
          onChange={e=>{const n=+e.target.value;level(n);desired.current=n;if(!lock.current)update({})}}/>
        <small>Холоднее<span>Теплее</span></small>
      </label></section>
      <Switch title="Повышенный комфорт" info="Снижает контрастность экрана." on={enhanced} disabled={loading} toggle={()=>update({enhanced:!enhanced})}/>
      <p>Фильтр действует во всех приложениях, пока запущена оболочка. Если включён ночной свет Windows, оттенки складываются.</p>
      <section><button className="prefRow" data-eye="windows" onClick={()=>system('nightLight')}>Ночной свет Windows<ArrowUpRight size={18}/></button></section>
    </>}
  </div>;
}
