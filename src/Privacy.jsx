import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,RefreshCw,ArrowUpRight,Search,X,Camera,Mic,MapPin} from 'lucide-react';
import {AppMark} from './Organize';
import {clock} from './clock.mjs';

const api=window.androidShell;
const caps={location:['Местоположение',MapPin],webcam:['Камера',Camera],microphone:['Микрофон',Mic]};
export const privacyRoute=key=>key==='privacy'||Object.hasOwn(caps,key);
const names={true:'Разрешено',false:'Запрещено',ask:'Запрашивать'};
const state=v=>names[v]||'Нет данных';
const device=v=>v===true?'Включено':v===false?'Выключено':'Нет данных';
const when=t=>{
  const d=new Date(t);
  return d.toLocaleDateString(formatLocale(),{day:'numeric',month:'short',year:'numeric'})+' · '+clock(d);
};
function grant(row){
  return row.grant!=null?state(row.grant):row.desktop?'Общие настройки для классических приложений':'Отдельное разрешение неизвестно';
}
function ListRow({item,icon,label,note,onClick,tag}){
  const I=icon;
  return <div className="prefLine"><button className="prefRow sessionSwitch" data-resource={tag}
      style={{gap:12}} onClick={onClick}>
    {item?<AppMark item={item}/>:I?<I size={21}/>:null}
    <span>{label}<small>{note}</small></span><ChevronRight size={18}/>
  </button></div>;
}
function Facts({entries}){
  return <section>{entries.map(([label,value])=><div className="prefLine appFact" key={label}>{label}<small>{value}</small></div>)}</section>;
}
export function Privacy({detail,back,system,scroll,subject}){
  const initial=detail==='privacy'?'':detail;
  const [cap,select]=useState(initial),[app,pick]=useState(''),[hours,period]=useState(24);
  const [all,mode]=useState(false),[query,filter]=useState(''),[data,set]=useState(),[busy,mark]=useState(false);
  const seq=useRef(0),pos=useRef(0);
  async function load(){
    const n=++seq.current;
    mark(true);
    const result=await api.preferences('privacyUsage','read').catch(()=>null);
    if(n!==seq.current)return;
    set(result?.items?result:null);mark(false);
  }
  useEffect(()=>{
    load();window.addEventListener('focus',load);
    return ()=>{seq.current++;window.removeEventListener('focus',load)};
  },[]);
  useEffect(()=>{
    const previous=e=>{
      if(app)pick('');
      else if(query)filter('');
      else if(cap!==initial){select(initial);mode(false)}
      else return;
      e.preventDefault();
    };
    window.addEventListener('privacy-back',previous);
    return ()=>window.removeEventListener('privacy-back',previous);
  },[app,cap,initial,query]);
  useLayoutEffect(()=>{
    if(scroll.current)scroll.current.scrollTop=cap&&!app?pos.current:0;
  },[cap,app]);
  const table=data?.items,selected=table?.[cap];
  const since=data?.at-hours*3600000;
  const recent=info=>info.rows.filter(r=>r.start&&Math.max(r.start,r.stop||0)>=since);
  const rows=selected?(all?selected.rows:recent(selected)).filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>all?a.name.localeCompare(b.name,'ru'):(b.stop||b.start)-(a.stop||a.start)):[];
  const entry=selected?.rows.find(r=>r.ref===app);
  const title=app?'Сведения о доступе':cap?caps[cap][0]:'Использование разрешений';
  const os=key=><div key={key} className="prefLine"><button className="prefRow" data-consent={key} onClick={()=>system(key)}>
    {key==='privacy'?'Конфиденциальность в Windows':'Изменить доступ в Windows'}<ArrowUpRight size={17}/></button></div>;
  const periods=<div className="sessionPresets" role="group" aria-label="Период">
    {[24,168].map(h=><button key={h} data-hours={h} aria-pressed={hours===h} onClick={()=>{pos.current=0;period(h)}}>{h===24?'24 часа':'7 дней'}</button>)}
  </div>;
  if(subject)return <div className="appBrowse privacyPage sessionPage"><header>
    <button aria-label="Назад" onClick={back}><ChevronLeft/></button>Разрешения
    <button aria-label="Обновить" disabled={busy} onClick={load}><RefreshCw size={19}/></button></header>
    <h3>{subject.name}</h3>
    {!data?<p role="status">{data===null?'Сведения недоступны':'Чтение разрешений…'}</p>:
      Object.entries(caps).map(([key,[name]])=>{
        const info=table[key],row=info.rows.find(r=>r.appKey===subject.id);
        const classic=row?.desktop??['desktop','portable'].includes(subject.kind);
        const rule=classic?info.classic:subject.kind==='package'?info.apps:null;
        return <section key={key}><button className="prefRow" data-app-consent={key} onClick={()=>system(key)}>
          <span>{name}
            <small>{info.device===false?'Отключено на устройстве':rule===false?'Отключено для группы приложений':row?grant(row):'Отдельной записи Windows нет'}</small>
            {row?.start&&<small>Последнее обращение · {when(row.stop||row.start)}</small>}
          </span><ArrowUpRight size={18}/></button></section>;
      })}
    <p>Нажмите на разрешение, чтобы открыть его настройки в Windows. Для классических программ действует общий переключатель.</p>
    {!data&&<section>{os('privacy')}</section>}
  </div>;
  return <><header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{title}
    <button disabled={busy} aria-label="Обновить" style={{marginLeft:'auto'}} onClick={load}><RefreshCw size={19}/></button></header>
  <div className="sessionPage privacyPage appBrowse">
    {!data?<><p role="status">{data===null?'Не удалось прочитать сведения Windows.':'Чтение разрешений…'}</p><section>{os(cap||'privacy')}</section></>:
      !cap?<>{periods}
        <section>{Object.entries(caps).map(([key,[name,I]])=>{
          const info=table[key],count=recent(info).length;
          return <ListRow key={key} tag={key} icon={I} label={name} note={device(info.device)+' · '+(info.partial?'Данные неполные':'Приложений за период: '+count)}
            onClick={()=>{pos.current=0;select(key)}}/>;
        })}</section>
        <p>Показаны последние доступные отметки текущего пользователя. История Windows может быть полнее.</p>
        <section>{os('privacy')}</section>
      </>:app?<>{entry?<><h3>{entry.name}</h3>
        <Facts entries={[[caps[cap][0],device(selected.device)],['Разрешение приложения',grant(entry)],
          ['Последнее обращение',entry.start?when(entry.start):'Нет данных'],...(entry.start?[['Завершение',entry.stop?when(entry.stop):'Нет отметки']]:[])]}/>
        {selected.device===false&&<p>Доступ отключён на устройстве. Сохранённые разрешения приложений не включают его.</p>}
        {entry.desktop&&<p>Для классических приложений Windows управляет доступом всей группы.</p>}
        <section>{Object.entries(caps).filter(([k])=>k!==cap&&table[k].rows.some(r=>r.ref===app)).map(([k,[name,I]])=>
          <ListRow key={k} label={name} tag={k} icon={I} note={grant(table[k].rows.find(r=>r.ref===app))}
            onClick={()=>{pos.current=0;select(k);filter('');mode(true)}}/>)}</section>
      </>:<p>Запись больше недоступна.</p>}
        <section>{os(cap)}</section></>:<>
        <Facts entries={[[cap==='location'?'Службы определения местоположения':'Доступ на устройстве',device(selected.device)],
          ['Приложения',state(selected.apps)],['Классические приложения',state(selected.classic)]]}/>
        {selected.device===false&&<p>Доступ отключён на устройстве. Сохранённые разрешения приложений не включают его.</p>}
        <section>{os(cap)}</section>
        {selected.partial&&<p role="alert">Windows предоставила неполные сведения.</p>}
        <div className="sessionPresets">{[false,true].map(v=><button key={String(v)} aria-pressed={all===v} data-grants={String(v)}
          onClick={()=>{pos.current=0;mode(v);filter('')}}>{v?'Разрешения':'Недавние'}</button>)}</div>
        {!all&&<>{periods}<p>Показано последнее известное обращение каждой программы. Дополнительные записи могут быть в разделе «Недавние действия» в Windows.</p></>}
        <label className="sessionSearch"><Search size={18}/><input type="search" value={query} aria-label="Найти приложение" placeholder="Найти приложение"
          onChange={e=>{pos.current=0;filter(e.target.value)}}/>{query&&<button aria-label="Очистить" onClick={()=>filter('')}><X size={17}/></button>}</label>
        {!rows.length?<p role="status">{query?'Ничего не найдено':all?'Нет записей о разрешениях':'За этот период записей нет'}</p>:
          <section>{rows.map(row=><ListRow key={row.ref} item={{...row,icon:data.marks?.[row.appKey]}} tag="app" label={row.name}
            note={all?grant(row):when(row.stop||row.start)} onClick={()=>{pos.current=scroll.current.scrollTop;pick(row.ref)}}/>)}</section>}
      </>}
  </div></>;
}
