import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Check,Search,X,ArrowUpRight,RefreshCw} from 'lucide-react';
import {clock,clockLabel,is24,setClock} from './clock.mjs';
import './date-time.css';

const api=window.androidShell;
const city=zone=>zone?.label?.replace(/^\(UTC[^)]*\)\s*/i,'')||zone?.id||'';
const pad=n=>String(n).padStart(2,'0');
const offset=n=>'UTC'+(n<0?'-':'+')+pad(Math.floor(Math.abs(n)/60))+':'+pad(Math.abs(n)%60);
const localTime=(now,mins)=>clockLabel((now.getUTCHours()*60+now.getUTCMinutes()+mins+1440)%1440);
const state=b=>b===true?'Включено':b===false?'Выключено':'Проверить в Windows';
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/\s+/g,'').replace('−','-');
function matches(z,term){
  const q=normalize(term);
  return normalize(z.label+' '+z.id+' '+offset(z.minutes)).includes(q)||
    (z.minutes%60===0&&[''+z.minutes/60,'+'+z.minutes/60].some(k=>q===k||q==='utc'+k));
}
function ZoneConfirm({item,now,submit,cancel,pending}){
  const ref=useRef();
  useLayoutEffect(()=>{const node=ref.current;node.showModal();return ()=>node.close()},[]);
  return <dialog ref={ref} className="zoneConfirm" aria-labelledby="zoneTitle" onCancel={e=>{e.preventDefault();if(!pending)cancel()}}>
    <strong id="zoneTitle">Изменить часовой пояс?</strong>
    <p>{city(item)} · {offset(item.minutes)}<br/>Местное время · {localTime(now,item.minutes)}</p>
    <p>Часовой пояс изменится для всех приложений Windows.</p>
    <footer><button disabled={pending} onClick={cancel}>Отмена</button>
      <button disabled={pending} data-set-zone onClick={submit}>{pending?'Применение…':'Применить'}</button></footer>
  </dialog>;
}
export default function DateTime({back,question,ask,tell,system,scroll}){
  const [info,set]=useState(),[now,tick]=useState(()=>new Date()),[pending,mark]=useState(false);
  const [term,search]=useState(''),[choice,choose]=useState(null);
  const input=useRef(),active=useRef(false),job=useRef(0),saving=useRef(false);
  const picking=!!question?.zones;
  const read=async()=>{
    if(saving.current)return;
    const version=++job.current;
    const result=await api.dateTime('read').catch(()=>null);
    if(!active.current||version!==job.current)return;
    tick(new Date());set(result?.zones?.length?result:null);
    choose(old=>result?.autoZone===false&&result?.zones?.some(z=>z.id===old)?old:null);
  };
  useEffect(()=>{
    active.current=true;read();
    const focused=()=>{if(!document.hidden)read()};
    let timer;
    const schedule=()=>{timer=setTimeout(()=>{
      if(!document.hidden)tick(new Date());
      schedule();
    },60020-Date.now()%60000)};
    schedule();
    const off=api.listen(e=>{if(e?.timeChanged)read()});
    window.addEventListener('focus',focused);
    document.addEventListener('visibilitychange',focused);
    return ()=>{active.current=false;off?.();clearTimeout(timer);window.removeEventListener('focus',focused);document.removeEventListener('visibilitychange',focused)};
  },[]);
  useLayoutEffect(()=>{
    if(scroll.current)scroll.current.scrollTop=0;
    choose(null);search('');
  },[picking]);
  useLayoutEffect(()=>{
    if(picking&&scroll.current)scroll.current.scrollTop=0;
  },[term]);
  useEffect(()=>{
    const close=e=>{
      if(saving.current||choice){e.preventDefault();if(!saving.current)choose(null)}
    };
    window.addEventListener('clock-back',close);
    return ()=>window.removeEventListener('clock-back',close);
  },[choice]);
  const format=async()=>{
    if(saving.current)return;
    saving.current=true;mark(true);
    const result=await api.preferences('clockFormat',!is24()).catch(()=>null);
    saving.current=false;
    if(typeof result?.h24==='boolean')setClock(result.h24);
    else if(active.current)tell('Не удалось сохранить формат времени');
    if(active.current)mark(false);
  };
  const apply=async()=>{
    if(saving.current||!choice||info.autoZone!==false)return;
    saving.current=true;job.current++;mark(true);
    const value=await api.dateTime('zone',choice).catch(()=>null);
    saving.current=false;
    if(!active.current)return;
    choose(null);mark(false);tick(new Date());
    if(!value?.changed||value.current!==choice){
      tell('Пояс не изменён. Проверьте параметры Windows.');read();return;
    }
    set(value);ask(null);
  };
  const title=picking?'Выбор часового пояса':'Дата и время';
  const header=<header><button aria-label="Назад" disabled={pending} onClick={back}><ChevronLeft/></button>{title}
    <button data-clock-refresh aria-label="Обновить время" onClick={read} disabled={pending}><RefreshCw size={18}/></button></header>;
  const windows=(label,sub)=><button className="prefRow" aria-label={label} onClick={()=>system('date')}>
    <span>{label}{sub&&<small>{sub}</small>}</span><ArrowUpRight size={17}/></button>;
  if(!info)return <div className="dateSettings">{header}{info===undefined?<p>Проверка времени…</p>:<section>
    <button className="prefRow" onClick={read}>Повторить загрузку</button>{windows('Дата и время Windows')}</section>}</div>;
  const zone=info.zones.find(z=>z.id===info.current),item=info.zones.find(z=>z.id===choice);
  if(picking){
    const list=info.zones.filter(z=>matches(z,term)).sort((a,b)=>Number(b.id===info.current)-Number(a.id===info.current)||a.minutes-b.minutes);
    return <div className="dateSettings">{header}
      {info.autoZone!==false?<section>{windows('Автовыбор часового пояса',state(info.autoZone))}</section>:<>
        <div className="zoneSearch"><Search size={18}/><input ref={input} aria-label="Поиск часового пояса" placeholder="Город или UTC" value={term} onChange={e=>search(e.target.value)}/>
          {term&&<button aria-label="Очистить поиск" onClick={()=>{search('');input.current?.focus()}}><X size={17}/></button>}</div>
        {!list.length?<p>Часовой пояс не найден</p>:<section role="radiogroup" aria-label="Часовые пояса">
          {list.map(z=><button key={z.id} role="radio" aria-checked={z.id===info.current} className="prefRow zoneChoice"
            onClick={()=>{input.current?.blur();if(z.id===info.current)back();else choose(z.id)}}>
            <i>{z.id===info.current&&<Check size={14} strokeWidth={3}/>}</i>
            <span>{city(z)}<small>{offset(z.minutes)} · {localTime(now,z.minutes)}</small></span>
          </button>)}
        </section>}
        {item&&<ZoneConfirm item={item} now={now} submit={apply} cancel={()=>choose(null)} pending={pending}/>}
      </>}
    </div>;
  }
  return <div className="dateSettings">{header}
    <section className="clockSample">
      <time>{clock(now)}</time>
      <div>{now.toLocaleDateString(formatLocale(),{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
      <small>{offset(info.minutes)} · {city(zone)||info.current}</small>
    </section>
    <section>{windows('Автоопределение времени',state(info.autoTime))}
      {info.autoTime===false&&<>{windows('Установить дату',now.toLocaleDateString(formatLocale()))}{windows('Установить время',clock(now))}</>}
      {windows('Автовыбор часового пояса',state(info.autoZone))}
      {info.autoZone===false&&<button className="prefRow" data-select-zone aria-label="Часовой пояс" onClick={()=>ask({zones:true})}>
        <span>Часовой пояс<small>{city(zone)||info.current} · {offset(info.minutes)}{info.dst?' · Летнее время':''}</small></span><ChevronRight size={17}/>
      </button>}
    </section>
    <section className="prefLine">
      <button className="prefRow" disabled={pending} onClick={format}><span>24-часовой формат<small>В оболочке · {clockLabel(785)}</small></span></button>
      <button role="switch" disabled={pending} aria-label="24-часовой формат" aria-checked={is24()} onClick={format}><i/></button>
    </section>
    <section>{windows('Синхронизация времени в Windows')}</section>
  </div>;
}
