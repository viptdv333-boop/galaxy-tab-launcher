import {clock} from './clock.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,Plus,Settings,CircleMinus,Trash2,Timer} from 'lucide-react';
import {clockLabel,lengths} from './quiet.mjs';
import {AppMark} from './Organize';
import {useHiddenApps} from './HiddenApps';
import './quiet.css';
const week=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const days=[1,2,3,4,5,6,0];
const labels=['До отключения','15 минут','30 минут','1 час','2 часа','3 часа','4 часа','8 часов'];
const duration=n=>labels[lengths.indexOf(n)];
const title={main:'Не беспокоить',apps:'Разрешённые приложения',hide:'Скрытие уведомлений',duration:'Длительность',plan:'Расписание'};
const areas=[['icons','Значки в строке состояния'],['badges','Индикаторы приложений'],['panel','Карточки в шторке']];
const timeText=r=>clockLabel(r.start)+' – '+clockLabel(r.end)+(r.end<=r.start?' (+1)':'');
function Switch({name,active,press,children}){
  return <button role="switch" aria-label={name} aria-checked={active} onClick={press}>{children||<span>{name}</span>}<i/></button>;
}
export function Wheel({count,value,change,label}){
  const ref=useRef(),timer=useRef();
  const at=()=>Math.max(0,Math.min(count-1,Math.round(ref.current.scrollTop/44)));
  React.useLayoutEffect(()=>{
    ref.current.scrollTop=value*44;
    return ()=>clearTimeout(timer.current);
  },[]);
  return <div ref={ref} className="quietWheel" role="spinbutton" tabIndex={0} aria-label={label}
    aria-valuemin={0} aria-valuemax={count-1} aria-valuenow={value}
    onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault();ref.current.scrollTop+=(e.key==='ArrowUp'?-44:44);
    }}}
    onScroll={()=>{clearTimeout(timer.current);timer.current=setTimeout(()=>change(at()),50)}}>
    {Array.from({length:count},(_,i)=><button key={i} aria-pressed={value===i} tabIndex={-1} onClick={()=>{
      ref.current.scrollTop=i*44;change(i);
    }}>{String(i).padStart(2,'0')}</button>)}
  </div>
}
function Schedule({rule,save,remove}){
  const [r,set]=useState(rule),timer=useRef();
  const patch=value=>set(s=>({...s,...value}));
  const part=(key,hour)=><Wheel count={hour?24:60} label={(key==='start'?'Начало':'Конец')+(hour?' · часы':' · минуты')}
    value={hour?Math.floor(r[key]/60):r[key]%60}
    change={n=>set(s=>({...s,[key]:hour?n*60+s[key]%60:Math.floor(s[key]/60)*60+n}))}/>;
  return <div className="quietPlan">
    <input aria-label="Название расписания" value={r.name} placeholder="Название расписания" maxLength={36} onChange={e=>patch({name:e.target.value})}/>
    <h3>Дни недели</h3>
    <div className="quietDays">{days.map(i=><button key={i} aria-pressed={!!(r.days&(1<<i))} onClick={()=>patch({days:r.days^(1<<i)})}>{week[i]}</button>)}</div>
    <div ref={timer} className="quietTimes">{['start','end'].map(k=><div key={k}>
      <span>{k==='start'?'Начало':'Конец'}</span>
      <div>{part(k,true)}<b>:</b>{part(k,false)}</div>
    </div>)}</div>
    <p>{!r.days?'Выберите хотя бы один день':r.end===r.start?'На сутки':r.end<r.start?'До следующего дня':timeText(r)}</p>
    <footer>{remove&&<button aria-label="Удалить расписание" onClick={remove}><Trash2/></button>}
      <button disabled={!r.days} onClick={()=>{
        const [h,m,hh,mm]=Array.from(timer.current.querySelectorAll('.quietWheel'),x=>Math.round(x.scrollTop/44));
        save({...r,name:r.name.trim()||'Не беспокоить',start:h*60+m,end:hh*60+mm});
      }}>Сохранить</button></footer>
  </div>;
}
function Exceptions({prefs,patch}){
  const [rows,list]=useState(null),[query,find]=useState(''),[hidden]=useHiddenApps();
  useEffect(()=>{
    let live=true;
    window.androidShell.notifications({action:'sources'}).then(data=>{
      if(!live)return;
      const unique=new Map();
      for(const row of data?.sources||[]){
        const key=row.appKey||row.source;
        if(key&&!hidden.has(row.appKey)&&!unique.has(key))unique.set(key,{...row,key});
      }
      list([...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru')));
    }).catch(()=>{if(live)list([])});
    return ()=>{live=false};
  },[hidden]);
  const visible=rows?.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <p>Для этих приложений индикаторы и карточки останутся видны. Учитываются и обычные настройки уведомлений.</p>
    <input type="search" aria-label="Найти приложение" placeholder="Поиск" value={query} onChange={e=>find(e.target.value)}/>
    <div className="quietGroup">{visible?.map(row=>{
      const on=prefs.allowed.includes(row.key);
      return <Switch key={row.key} name={row.name} active={on} press={()=>patch({allowed:on?prefs.allowed.filter(id=>id!==row.key):[...prefs.allowed,row.key]})}>
        <AppMark item={row}/><span>{row.name}</span>
      </Switch>;
    })}</div>
    {!visible?.length&&<p>{rows?'Нет доступных приложений':'Загрузка…'}</p>}
  </>;
}
export default function QuietPage({quiet,settings,back}){
  const {prefs:p,active,expires,label}=quiet;
  const [page,open]=useState('main'),[rule,edit]=useState(null),[failed,error]=useState(false);
  const root=useRef(null);
  const goBack=()=>page==='main'?back():open('main');
  const patch=(data,done=false)=>{
    const ok=quiet.save(data);error(!ok);
    if(ok&&done)open('main');
  };
  useEffect(()=>{
    const handle=e=>{e.preventDefault();e.stopImmediatePropagation();goBack()};
    window.addEventListener('shade-back',handle,true);
    return ()=>window.removeEventListener('shade-back',handle,true);
  },[page,back]);
  React.useLayoutEffect(()=>{root.current.closest('.quickSub,.inbox')?.scrollTo?.(0,0);},[page]);
  const existing=p.rules.some(r=>r.id===rule?.id);
  const update=next=>patch({rules:next,skip:0,configured:true},true);
  const mode=active?(expires?'До '+clock(new Date(expires)):'Включено'):'Выключено';
  return <div className="quietPage" ref={root}>
    <header><button aria-label="Назад" onClick={goBack}><ChevronLeft/></button><strong>{title[page]}</strong></header>
    {failed&&<p role="alert">Не удалось сохранить изменения</p>}
    {page==='main'&&<>
      <div className="quietGroup quietMain"><Switch name="Не беспокоить в оболочке" active={active} press={()=>error(!quiet.toggle())}>
        <CircleMinus/><span>{mode}{label&&<small>{label}</small>}</span>
      </Switch></div>
      <p>В оболочке скрываются выбранные индикаторы и уведомления. Звуки и всплывающие баннеры регулируются в Windows.</p>
      <div className="quietGroup">
        <button onClick={()=>open('duration')}><span>Длительность<small>{duration(p.duration)}</small></span><ChevronRight/></button>
        <button onClick={()=>open('apps')}><span>Разрешённые приложения<small>{p.allowed.length?'Выбрано · '+p.allowed.length:'Нет исключений'}</small></span><ChevronRight/></button>
        <button onClick={()=>open('hide')}><span>Скрытие уведомлений</span><ChevronRight/></button>
      </div>
      <h3>Расписание</h3>
      <div className="quietGroup">
        {p.rules.map(r=><div className="quietRule" key={r.id}>
          <button onClick={()=>{edit(r);open('plan')}}><span>{r.name}<small>{timeText(r)} · {r.days===127?'Ежедневно':days.filter(i=>r.days&(1<<i)).map(i=>week[i]).join(', ')}</small></span></button>
          <Switch name={r.name} active={r.enabled} press={()=>update(p.rules.map(t=>t.id===r.id?{...r,enabled:!r.enabled}:t))}><></></Switch>
        </div>)}
        <button onClick={()=>{edit({id:crypto.randomUUID(),name:'',enabled:true,start:1320,end:420,days:127});open('plan')}}><Plus/>Добавить расписание</button>
      </div>
      <button className="quietSystem" onClick={()=>settings('focus')}><Timer/>Фокусировка<ChevronRight/></button>
      <button className="quietSystem" onClick={()=>settings('quiet')}><Settings/>Не беспокоить в Windows<ChevronRight/></button>
    </>}
    {page==='duration'&&<><p>При включении вручную</p><div className="quietGroup">{lengths.map(n=>
      <button key={n} role="radio" aria-checked={n===p.duration} onClick={()=>patch({duration:n,configured:true},true)}><span>{duration(n)}</span>{p.duration===n&&<Check/>}</button>)}</div></>}
    {page==='apps'&&<Exceptions prefs={p} patch={patch}/>}
    {page==='hide'&&<><p>Карточки снова появятся после отключения режима, если они ещё хранятся в Windows. Оповещения центра безопасности останутся видны.</p>
      <div className="quietGroup">{areas.map(([k,name])=><Switch key={k} name={name} active={p[k]}
        press={()=>patch({[k]:!p[k],configured:true})}/>)}</div></>}
    {page==='plan'&&<Schedule rule={rule} save={r=>update(existing?p.rules.map(x=>r.id===x.id?r:x):[...p.rules,r])}
      remove={existing?()=>update(p.rules.filter(x=>rule.id!==x.id)):null}/>}
  </div>
}
