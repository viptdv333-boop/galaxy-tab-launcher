import {formatLocale} from './locale-format.mjs';
import React,{useState,useEffect,useRef,useMemo,useLayoutEffect} from 'react';
import {ChevronLeft,ChevronRight,ArrowUpRight,RefreshCw,Search,X} from 'lucide-react';
import {clock} from './clock.mjs';
const api=window.androidShell;
const read=op=>api.preferences('systemPages',op).catch(()=>null);
const kinds={managed:'Рабочая или доменная учётная запись',microsoft:'Учётная запись Microsoft',local:'Локальная учётная запись',online:'Сетевая учётная запись'};
function stamp(t){
  if(!Number.isFinite(t)||t<=0)return 'Нет данных';
  const d=new Date(t);
  return d.toLocaleDateString(formatLocale(),{day:'numeric',month:'short',year:'numeric'})+' · '+clock(d);
}
function Header({back,title,busy,refresh}){
  return <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{title}
    <button disabled={busy} aria-label="Обновить сведения" style={{marginLeft:'auto'}} onClick={refresh}><RefreshCw size={18}/></button></header>;
}
function Link({section,label,note,system,action}){
  return <div className="prefLine"><button data-history={action?'open':undefined} data-windows={section} className="prefRow" onClick={action||(()=>system(section))}>
    <span>{label}{note&&<small>{note}</small>}</span>{action?<ChevronRight size={18}/>:<ArrowUpRight size={18}/>}</button></div>;
}
function Fact({label,children}){
  return <div className="prefLine appFact"><strong>{label}</strong><small>{children}</small></div>;
}
function useRead(op){
  const [value,set]=useState(),[busy,wait]=useState(false),seq=useRef(0);
  async function load(){
    const n=++seq.current;wait(true);
    const r=await read(op);
    if(n===seq.current){wait(false);set(r?.error?null:r||null)}
  }
  useEffect(()=>{
    load();window.addEventListener('focus',load);
    return ()=>{seq.current++;window.removeEventListener('focus',load)};
  },[op]);
  return [value,busy,load];
}
export function Accounts({account,system,back}){
  const [info,busy,refresh]=useRead('account');
  return <><Header title="Учётная запись" {...{back,busy,refresh}}/>
    <div className="sessionPage appBrowse accountPage">
      <section><Fact label={info?.name||account||'Пользователь'}>{kinds[info?.kind]||'Учётная запись Windows'}</Fact>
        {info?.computer&&<Fact label="Имя компьютера">{info.computer}</Fact>}
        <Link section="accounts" label="Ваши данные" system={system}/>
      </section>
      {info===null&&<p role="alert">Не удалось получить данные профиля. Откройте «Ваши данные».</p>}
      <section><Link section="signIn" label="Варианты входа" note="Windows Hello, ПИН-код и пароль" system={system}/>
        <Link section="syncAccount" label="Резервное копирование Windows" system={system}/></section>
      <h3>Управление учётными записями</h3>
      <section><Link section="emailAccounts" label="Почта и учётные записи" system={system}/>
        <Link section="workAccount" label="Доступ к работе или учёбе" system={system}/>
        <Link section="otherUsers" label="Другие пользователи" system={system}/></section>
    </div></>;
}
const status=['Не начато','Выполняется','Успешно','С ошибками','Ошибка','Отменено'];
function failed(item){return [3,4,5].includes(item.result)}
function History({back,system,scroll,leave}){
  const [history,busy,refresh]=useRead('history'),[query,type]=useState(''),[kind,filter]=useState('all'),[limit,more]=useState(30);
  const rows=useMemo(()=>{
    const q=query.toLowerCase().trim();
    return (history?.rows||[]).filter(r=>(kind==='all'||(kind==='errors'?failed(r):r.op===2))&&
      (!q||(r.title+' 0x'+r.code).toLowerCase().includes(q)));
  },[history,kind,query]);
  useEffect(()=>{
    const undo=e=>{
      if(query)type('');
      else if(kind!=='all')filter('all');
      else if(leave)leave();
      else return;
      e.preventDefault();
    };
    window.addEventListener('updates-back',undo);
    return ()=>window.removeEventListener('updates-back',undo);
  },[query,kind,leave]);
  useLayoutEffect(()=>{more(30);if(scroll.current)scroll.current.scrollTop=0},[query,kind]);
  return <><Header title="Журнал обновлений" {...{back,busy,refresh}}/>
    <div className="appBrowse sessionPage updateHistory">
      <label className="sessionSearch"><Search size={18}/><input type="search" value={query} placeholder="Название, KB или код ошибки"
        aria-label="Поиск обновлений" onChange={e=>type(e.target.value)}/>{query&&<button aria-label="Очистить" onClick={()=>type('')}><X size={18}/></button>}</label>
      <div className="sessionPresets">{[['all','Все'],['errors','Ошибки'],['removed','Удаления']].map(([k,label])=>
        <button key={k} data-status={k} aria-pressed={kind===k} onClick={()=>filter(k)}>{label}</button>)}</div>
      <section><Link section="updateHistory" label="Журнал в Windows" system={system}/></section>
      {history?.partial&&<p role="alert">Список изменился. Обновите сведения.</p>}
      {history?.rows?<><h3 role="status">Найдено {rows.length} из {history.rows.length}</h3>
        <section>{rows.slice(0,limit).map((r,i)=><Fact key={i} label={r.title}>
          {stamp(r.time)} · {r.op===2?'Удаление':'Установка'} · {status[r.result]||'Нет данных'}
          {failed(r)&&r.code!=='00000000'&&' · 0x'+r.code}
        </Fact>)}</section>
        {rows.length>limit&&<button className="doneApps" onClick={()=>more(limit+30)}>Показать ещё</button>}</>:
        <p role="status">{busy?'Чтение журнала…':'Не удалось открыть журнал. Обновите сведения.'}</p>}
    </div></>;
}

function Overview({back,system,history}){
  const [info,loading,reload]=useRead('status'),[result,show]=useState(),[waiting,hold]=useState(false);
  const seq=useRef(0),timer=useRef(),scanning=useRef(false);
  async function check(op){
    clearTimeout(timer.current);
    if(op==='scan')scanning.current=true;
    const n=++seq.current;
    hold(true);
    const r=await read(op);
    if(n!==seq.current)return;
    show(r||{error:'unavailable'});
    if(r?.busy){
      scanning.current=true;
      timer.current=setTimeout(()=>check('available'),1500);
    }else{
      hold(false);
      if(scanning.current)reload();
      scanning.current=false;
    }
  }
  useEffect(()=>{
    const inspect=()=>{if(!scanning.current)check('available')};
    inspect();window.addEventListener('focus',inspect);
    return ()=>{window.removeEventListener('focus',inspect);clearTimeout(timer.current);seq.current++};
  },[]);
  const v=info?.version;
  const generation=Number(v?.build)>=22000?'11':'10';
  const ok=result?.result===2&&Array.isArray(result.items);
  return <><Header title="Обновление ПО" back={back} busy={loading||waiting} refresh={()=>{reload();check('available')}}/>
    <div className="appBrowse sessionPage updatePage">
      {info===null&&<p role="alert">Не удалось получить сведения Windows.</p>}
      <section>
        {v?.build&&<Fact label={'Windows '+generation+' '+(v.edition==='Professional'?'Pro':v.edition||'')}>
          {[v.version,'Сборка '+v.build+(v.revision!=null?'.'+v.revision:'')].filter(Boolean).join(' · ')}
        </Fact>}
        <Fact label="Последняя автоматическая проверка">{loading&&info===undefined?'Чтение…':stamp(info?.last)}</Fact>
        {info?.restart===true&&<Link label="Требуется перезагрузка" section="restartOptions" note="Выбрать время в Windows" system={system}/>}
        {info?.restart===false&&<Fact label="Перезагрузка">Не требуется</Fact>}
      </section>
      <button className="doneApps" data-scan disabled={waiting} onClick={()=>check('scan')}>{waiting?(result?.busy?'Идёт проверка…':'Чтение сведений…'):'Проверить обновления'}</button>
      <p role="status">{waiting?'Запрашиваю сведения у Windows…':ok?
        (result.online?'Проверено '+stamp(result.at):'Сохранённые данные Windows')+' · Доступно '+result.items.length:
        result?.error==='focus'?'Вернитесь в настройки и повторите проверку.':'Проверка не завершена. Откройте Центр обновления Windows.'+(typeof result?.error==='string'&&/^[0-9A-F]{8}$/.test(result.error)?' Код 0x'+result.error:'')}</p>
      {ok&&!!result.items.length&&<section>{result.items.map((r,i)=><Fact key={i} label={r.title}>
        {[r.optional?'Необязательное':'',r.downloaded?'Загружено':'Ожидает загрузки',!r.downloaded&&r.bytes>0&&'до '+Math.max(.1,r.bytes/1048576).toLocaleString(formatLocale(),{maximumFractionDigits:1})+' МБ'].filter(Boolean).join(' · ')}
      </Fact>)}</section>}
      <section><Link label="Центр обновления Windows" note="Загрузка и установка" section="updates" system={system}/>
        <Link label="Журнал обновлений" note={info?.count!=null?'Записей · '+info.count:''} action={history}/></section>
      {info?.latest&&<><h3>Последняя успешная установка</h3><section><Fact label={info.latest.title}>{stamp(info.latest.time)}</Fact></section></>}
      <section>{[['activeHours','Период активности'],['optionalUpdates','Необязательные обновления'],['updateOptions','Дополнительные параметры'],['delivery','Оптимизация доставки']].map(([section,label])=>
        <Link key={section} {...{section,label,system}}/>)}</section>
    </div></>;
}
export function Updates({detail,back,system,scroll}){
  const [nested,inside]=useState(false);
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[nested]);
  return nested||detail==='updateHistory'?
    <History {...{back,scroll,system}} leave={nested?()=>inside(false):null}/>:
    <Overview back={back} system={system} history={()=>inside(true)}/>;
}
