import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useRef,useState,useMemo,useLayoutEffect} from 'react';
import {ArrowDown,ArrowUp,ArrowUpRight,Check,ChevronDown,ChevronLeft,ChevronRight,Globe,Info,Network,RefreshCw,Wifi} from 'lucide-react';
import {bytes,summarize,total} from './traffic.mjs';
import {checkIconContrast} from './iconContrast';
import {suppressRelease} from './usePanelSwipe';
import './network-usage.css';

const api=window.androidShell;
const date=(ms,options={day:'numeric',month:'short'})=>new Date(ms).toLocaleString(formatLocale(),options);
import {clock} from './clock.mjs';
const hour=ms=>clock(new Date(ms));
const kind=p=>({ethernet:'Ethernet',wifi:'Wi-Fi',mobile:'Мобильная сеть',virtual:'Виртуальная сеть'})[p.kind]||'Сеть';
const badge=p=>p.primary?'Основное подключение':({InternetAccess:'Доступ в интернет',LocalAccess:'Локальная сеть',ConstrainedInternetAccess:'Ограниченный доступ',None:'Нет подключения'})[p.level]||'Состояние неизвестно';
function NetIcon({p}){return p.kind==='wifi'?<Wifi/>:p.kind==='ethernet'?<Network/>:<Globe/>}
function Pair({row}){
  return <div className="netPair">
    <span><small><ArrowDown/>Получено</small>{bytes(row.rx)}</span>
    <span><small><ArrowUp/>Отправлено</small>{bytes(row.tx)}</span>
  </div>;
}
function Chart({stats,usage}){
  const {slots,hourly,sums}=stats;
  const [index,pick]=useState(null),press=useRef(null);
  // A quick tap after a horizontal scrub can end without a synthetic click.
  // Accept a stationary finger release only; never consume a vertical scroll.
  const resetTouch=e=>{
    const start=press.current;press.current=null;
    if(start&&start.id===e.pointerId&&Math.hypot(start.x-e.clientX,start.y-e.clientY)<10){
      suppressRelease();pick(null);
    }
  };
  const max=Math.max(1,...slots.map(total)),selected=slots[index];
  const track=e=>{
    const box=e.currentTarget.getBoundingClientRect();
    pick(Math.max(0,Math.min(slots.length-1,Math.floor((e.clientX-box.left)*slots.length/box.width))));
  };
  const tick=at=>hourly?hour(at):date(at);
  const when=slot=>hourly?hour(slot.at)+' – '+hour(Math.min(slot.until,usage.end)):date(slot.at,{day:'numeric',month:'long',weekday:'short'});
  if(!sums)return <section className="netMessage">Windows не предоставила статистику за этот период</section>;
  const empty=selected&&!selected.observed;
  const seen=slots.filter(s=>s.observed).length;
  return <section className="netChart">
    <div><span>{selected?when(selected):hourly?'Сегодня, '+date(usage.end):date(usage.start)+' – '+date(usage.end)}</span>
      {selected&&<button onPointerDown={e=>{if(e.pointerType==='touch'&&e.isPrimary)press.current={id:e.pointerId,x:e.clientX,y:e.clientY}}}
        onPointerUp={resetTouch} onPointerCancel={()=>{press.current=null}} onClick={()=>pick(null)}>Весь период</button>}</div>
    <b>{empty||!seen?'Нет записей':bytes(total(selected||sums))}</b>
    {!!slots.length&&<><div className="netBars" role="slider" tabIndex={0} aria-label={hourly?'Трафик по часам':'Трафик по дням'}
      aria-valuemin={0} aria-valuemax={slots.length} aria-valuenow={selected?index+1:0}
      aria-valuetext={selected?when(selected)+' · '+bytes(total(selected)):'Весь период'}
      onPointerDown={e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);track(e)}}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))track(e)}}
      onPointerCancel={()=>pick(null)}
      onKeyDown={e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();
        const n=e.key==='Home'?-1:e.key==='End'?slots.length-1:(index??-1)+(e.key==='ArrowRight'?1:-1);
        pick(n<0?null:Math.min(n,slots.length-1));
      }}>
      {slots.map((s,i)=><div key={s.at} data-dim={!!selected&&i!==index} data-chosen={i===index}>
        <span style={{height:(100*total(s)/max)+'%',minHeight:total(s)?3:0}}><i style={{height:100*s.tx/(total(s)||1)+'%'}}/></span></div>)}
    </div>
    <div className="netTicks"><span>{tick(slots[0].at)}</span>{slots.length>4&&<span>{tick(slots[Math.floor(slots.length/2)].at)}</span>}
      {slots.length>1&&<span>{tick(slots.at(-1).at)}</span>}</div></>}
    {!empty&&!!seen&&<Pair row={selected||sums}/>}
    {!selected&&!hourly&&seen!==slots.length&&<p>Дней с записями Windows · {seen} из {slots.length}</p>}
  </section>;
}
function Properties({current,details,system}){
  const d=details||{},cost={Unrestricted:'Без ограничений',Fixed:'Фиксированный лимит',Variable:'Оплата за объём'}[current.cost];
  const info=[['Подключение',badge(current)],['Тип сети',kind(current)],['Тарификация',cost],['Адаптер',d.adapter],
    ['Скорость соединения',d.speed>0&&d.speed<1e13?(d.speed/1e6).toLocaleString(formatLocale())+' Мбит/с':null],
    ['Настройка IPv4',d.dhcp==null?null:d.dhcp?'Автоматически (DHCP)':'Вручную'],
    ['IPv4',d.ipv4],['IPv6',d.ipv6],['Шлюз',d.gateway],['DNS',d.dns]];
  return <><h3 dir="auto">{current.name}</h3><section>
    {info.map(([k,v])=>v?.length?<div className="netProperty" key={k}>{k}<small>{Array.isArray(v)?v.join('\n'):v}</small></div>:null)}
  </section><section>
    <button className="prefRow" onClick={()=>system(current.kind==='ethernet'?'ethernet':current.kind==='wifi'?'wifi':'network')}>Настройки сети Windows<ArrowUpRight size={18}/></button>
  </section></>;
}
function Apps({stats,usage}){
  const [art,icons]=useState(new Map()),[expanded,toggle]=useState(null),[limit,more]=useState(12);
  useEffect(()=>{
    let live=true;
    const batch=stats.rows.slice(Math.max(0,limit-12),limit).filter(r=>r.key).map(r=>r.name);
    if(batch.length)api.preferences('network-icons',batch).then(items=>{
      if(live&&Array.isArray(items))icons(old=>new Map([...old,...items.map(([k,label,img])=>[k,{label,img}])]));
    }).catch(()=>{});
    return ()=>{live=false};
  },[stats,limit]);
  const top=Math.max(1,...stats.rows.map(total));
  return <><h3>Приложения · {date(usage.start)}{date(usage.start)!==date(usage.end)?' – '+date(usage.end):''}</h3>
    {stats.over&&<p>Windows обновляет общий расход и данные приложений в разное время. Суммы могут отличаться.</p>}
    {!stats.rows.length?<p>{stats.attributed?'Расход по приложениям не зарегистрирован':'Windows не предоставила детализацию по приложениям'}</p>:
      <section className="netApps">{stats.rows.slice(0,limit).map((row,i)=>{
        const icon=art.get(row.name),open=expanded===i;
        return <div key={row.key??'__rest__'}>
          <button aria-expanded={open} onClick={e=>{
            const node=e.currentTarget.parentElement;
            toggle(open?null:i);
            if(!open)requestAnimationFrame(()=>node?.scrollIntoView({block:'nearest',behavior:'smooth'}));
          }}>
            <i aria-hidden="true">{icon?<img src={icon.img} onLoad={checkIconContrast}/>:row.key?row.name[0].toUpperCase():<Globe size={19}/>}</i>
            <span><span dir="auto">{icon?.label||row.name}</span><b style={{width:Math.max(1,100*total(row)/top)+'%'}}/></span>
            <small>{bytes(total(row))}</small><ChevronDown size={16}/>
          </button>
          {open&&<><Pair row={row}/>{!row.key&&<p>Разница между общим расходом и данными приложений за выбранный период.</p>}</>}
        </div>;
      })}{limit<stats.rows.length&&<button className="netMore" onClick={()=>more(n=>n+12)}>Показать ещё<ChevronDown size={18}/></button>}</section>}
  </>;
}

const periods=[[1,'Сегодня'],[7,'7 дней'],[30,'30 дней']];
export function NetworkUsage({back,question,ask,system,scroll}){
  const [id,select]=useState(''),[days,period]=useState(7),[report,store]=useState(),[busy,wait]=useState(false);
  const seq=useRef(0),pos=useRef(0);
  const sub=question?.net;
  const current=report?.profiles?.find(p=>p.id===report.id);
  const stats=useMemo(()=>summarize(report?.usage,days),[report,days]);
  const load=async()=>{
    const token=++seq.current;
    wait(true);
    const result=await api.networkUsage(id,days).catch(()=>null);
    if(token!==seq.current)return;
    store(result);wait(false);
  };
  useEffect(()=>{
    load();
    const refresh=()=>{if(!document.hidden)load()};
    window.addEventListener('focus',refresh);
    window.addEventListener('online',refresh);window.addEventListener('offline',refresh);
    return ()=>{
      ++seq.current;
      window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh);
      api.networkUsage(null).catch(()=>{});
    };
  },[id,days]);
  const open=net=>{pos.current=scroll.current?.scrollTop||0;ask({net})};
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=sub?0:pos.current},[sub]);
  const choose=key=>{
    if(key!==id){store(undefined);select(key);pos.current=0}
    ask(null);
  };
  const profiles=report?.profiles||[];
  const menu=sub==='networks'&&profiles.length>0,info=sub==='details'&&current;
  return <div className="netPage" aria-busy={busy}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
      <strong>{menu?'Выбор сети':info?'Сведения о сети':'Сеть и Интернет'}</strong>
      <button aria-label="Обновить" onClick={load} disabled={busy}><RefreshCw size={19}/></button>
    </header>
    {menu?<>{[true,false].map(online=>{
      const list=profiles.filter(p=>(p.level!=='None')===online);
      return !!list.length&&<React.Fragment key={String(online)}>
        <h3>{online?'Подключены':'Сохранённые сети'}</h3>
        <section role="radiogroup">{list.map(p=><button className="netSelect" key={p.id} role="radio" aria-checked={p.id===current?.id} onClick={()=>choose(p.id)}>
          <NetIcon p={p}/><span dir="auto">{p.name||kind(p)}<small>{kind(p)} · {badge(p)}</small></span>{p.id===current?.id&&<Check size={19}/>}
        </button>)}</section></React.Fragment>;
    })}<button className="prefRow" onClick={()=>choose('')}>Использовать текущую сеть</button></>:
    info?<Properties current={current} details={report.details} system={system}/>:
    <>{current?<><section className="netCurrent">
      <button className="netSelect" aria-label="Выбрать сеть" onClick={()=>open('networks')}>
        <NetIcon p={current}/><span dir="auto">{current.name||kind(current)}<small>{kind(current)} · {badge(current)}</small></span><ChevronDown size={19}/></button>
      <button aria-label="Сведения о сети" onClick={()=>open('details')}><Info size={21}/></button>
    </section>
    <h3>Использование данных</h3>
    <div className="netPeriods">{periods.map(([n,label])=><button key={n} aria-pressed={days===n} onClick={()=>{
      if(days!==n){store(prev=>({...prev,usage:null}));period(n)}
    }}>{label}</button>)}</div>
    {stats?<React.Fragment key={report.id+':'+days+':'+report.usage.end}>
      <Chart stats={stats} usage={report.usage}/>
      <Apps stats={stats} usage={report.usage}/>
    </React.Fragment>:<p role="status">Загрузка статистики…</p>}</>:
    <section className="netMessage" role="status">
      {busy||report===undefined?'Проверка подключений…':report?.status==='offline'?'Сетевые профили не найдены':
        report?.status==='gone'?'Эта сеть больше недоступна':'Не удалось получить сведения о сети'}
      {!busy&&report!==undefined&&<button className="prefRow" onClick={()=>id?choose(''):load()}>{id?'Перейти к текущей сети':'Повторить'}</button>}
    </section>}
    <section className="netLinks">
      <button className="prefRow" data-open="dataUsage" onClick={()=>system('dataUsage')}>Лимиты трафика Windows<ArrowUpRight size={18}/></button>
      <button className="prefRow" data-open="network" onClick={()=>system('network')}>Параметры сети Windows<ChevronRight size={18}/></button>
    </section></>}
  </div>;
}
