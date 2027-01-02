import {formatLocale} from './locale-format.mjs';
import {Privacy} from './Privacy';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,ArrowDownWideNarrow,Check,ChevronLeft,ChevronRight,Search,RefreshCw,X,Settings,Folder,Calculator,Trash2} from 'lucide-react';
import {checkIconContrast} from './iconContrast';
import {normal} from './settingsIndex';
import './app-browser.css';

const api=window.androidShell;
const request=(action,id,value)=>api.preferences('app-browser',{action,id,value}).catch(()=>null);
const kinds={package:'Приложение Windows',desktop:'Программа Windows',system:'Системное приложение',portable:'Переносное приложение',shortcut:'Ярлык'};
const filters={all:'Все',open:'Можно запустить',package:'Пакеты Windows',desktop:'Классические программы',notices:'С настройкой уведомлений'};
const sorting={name:'Название',bytes:'Размер',stamp:'Дата установки'};
const date=n=>new Date(n).toLocaleDateString(formatLocale(),{timeZone:'UTC'});
const size=n=>n>=1073741824?(n/1073741824).toLocaleString(formatLocale(),{maximumFractionDigits:2})+' ГБ':
 n>=1048576?(n/1048576).toLocaleString(formatLocale(),{maximumFractionDigits:1})+' МБ':Math.ceil(n/1024)+' КБ';
const builtin={files:Folder,settings:Settings,calc:Calculator};
function Emblem({item,icon}){
  const Special=builtin[item.id];
  return <i className="appEmblem" aria-hidden="true" data-art={!!icon} style={{'--hue':(item.name.charCodeAt(0)*43+item.name.length*11)%360}}>
    {icon?<img src={icon} alt="" onLoad={checkIconContrast}/>:Special?<Special size="62%"/>:item.name.slice(0,1).toUpperCase()}
  </i>;
}

export function AppBrowser({back,tell,system,question,ask,scroll}){
  const [result,set]=useState(),[busy,wait]=useState(false),[icons,art]=useState({});
  const [query,type]=useState(''),[filter,restrict]=useState('all'),[sort,order]=useState('name');
  const seq=useRef(0),before=useRef(0),list=useRef(),seen=useRef(new Set());
  const id=question?.appId;
  const current=result?.rows.find(row=>row.id===id);
  async function load(){
    const n=++seq.current;
    wait(true);
    const data=await request('list');
    if(n!==seq.current)return;
    wait(false);
    if(data?.rows){set(data);seen.current.clear();art({})}
    else set(null);
  }
  useEffect(()=>{
    load();
    const unsubscribe=api.listen(data=>{if(data?.appsChanged)load()});
    return ()=>{unsubscribe();seq.current++};
  },[]);
  const rows=useMemo(()=>{
    const target=normal(query);
    const selected=(result?.rows||[]).filter(row=>(filter==='all'||row.kind===filter||
      filter==='open'&&row.launchable||filter==='notices'&&row.notifications!=null)
      &&(!target||normal([row.name,row.registeredName,row.publisher,row.version].filter(Boolean).join(' ')).includes(target)));
    const compare=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
    return selected.sort((a,b)=>(sort==='name'?0:(b[sort]||0)-(a[sort]||0))||compare.compare(a.name,b.name));
  },[result,query,filter,sort]);
  useEffect(()=>{
    // A reply may arrive after a tap switched the list to a details page.
    const add=keys=>{
      const fresh=keys.filter(k=>!seen.current.has(k));
      for(const key of fresh)seen.current.add(key);
      for(let i=0;i<fresh.length;i+=20){
        const batch=fresh.slice(i,i+20);
        request('icons',null,batch).then(items=>{
          if(!Array.isArray(items)){for(const key of batch)seen.current.delete(key);return}
          if(items.length)art(old=>({...old,...Object.fromEntries(items)}));
        });
      }
    };
    if(current)add([current.id]);
    const watch=new IntersectionObserver(entries=>add(entries.filter(v=>v.isIntersecting).map(v=>v.target.dataset.emblem)),{root:scroll.current,rootMargin:'200px'});
    for(const el of list.current?.querySelectorAll('[data-emblem]')||[])watch.observe(el);
    return ()=>watch.disconnect();
  },[rows,current,question]);
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=question?0:before.current},[question]);
  function show(target){
    before.current=scroll.current.scrollTop;
    ask(target);
  }
  async function run(action,value){
    if(busy)return;
    wait(true);
    const ok=await request(action,id,value);
    wait(false);
    if(action==='uninstall'){
      if(ok==='started')tell('Запущено удаление приложения');
      else if(ok!=='cancelled'){tell('Не удалось проверить программу удаления');load()}
      return;
    }
    if(!ok){tell('Не удалось выполнить действие. Обновите список приложений.');return}
    if(action==='notify')set(data=>({...data,rows:data.rows.map(row=>row.id===id?{...row,notifications:value}:row)}));
  }
  const heading=id?'О приложении':question?.sort?'Фильтр и сортировка':'Установленные приложения';
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{heading}
    {!question&&<button aria-label="Обновить" onClick={load} disabled={busy}><RefreshCw size={19}/></button>}</header>;
  function choice(items,selected,apply,label){
    return <><h3>{label}</h3><section role="radiogroup" aria-label={label}>
      {Object.entries(items).map(([key,text])=><div className="prefLine" key={key}>
        <button className="prefRow" role="radio" aria-checked={selected===key} onClick={()=>{before.current=0;apply(key)}}>{text}{selected===key&&<Check size={20}/>}</button>
      </div>)}</section></>;
  }
  if(!result)return <div className="appBrowse">{header}<p>{result===null?'Не удалось получить данные.':'Загрузка приложений…'}</p>
    {result===null&&<button className="prefRow" onClick={load}>Повторить</button>}</div>;
  if(question?.sort)return <div className="appBrowse">{header}
    {choice(filters,filter,restrict,'Показать')}{choice(sorting,sort,order,'Сортировка')}
    <button className="doneApps" onClick={back}>Готово</button></div>;
  if(question?.grants&&current)return <Privacy detail="privacy" subject={current} {...{back,system,scroll}}/>;
  if(id)return <div className="appBrowse">{header}
    {!current?<p>Приложение больше не найдено.</p>:<>
      <div className="appIdentity"><Emblem item={current} icon={icons[id]}/><strong>{current.name}</strong><small>{kinds[current.kind]}</small></div>
      {current.launchable&&id!=='settings'&&<button className="doneApps" disabled={busy} onClick={()=>run('open')}>Открыть</button>}
      {current.launchable&&<section><button data-app-grants className="prefRow" disabled={busy} onClick={()=>ask({appId:id,grants:true})}>
        Разрешения<ChevronRight size={17}/></button></section>}
      {current.notifications!=null&&<section><div className="prefLine">
        <button className="prefRow" disabled={busy} onClick={()=>run('notify',!current.notifications)}>Уведомления в оболочке</button>
        <button role="switch" disabled={busy} aria-label="Уведомления в оболочке" aria-checked={current.notifications} onClick={()=>run('notify',!current.notifications)}><i/></button>
      </div></section>}
      <section>{[['Название в Windows',current.registeredName],['Издатель',current.publisher],['Версия',current.version],['Установлено',current.stamp&&date(current.stamp)],['Размер по данным Windows',current.bytes&&size(current.bytes)]].map(([key,val])=>val?<div className="prefLine appFact" key={key}>{key}<small>{val}</small></div>:null)}</section>
      {current.launchable&&current.removable&&<section><button className="prefRow" data-remove-app="" disabled={busy} onClick={()=>run('uninstall')}>
        {current.desktopFile?'Удалить файл':'Удалить приложение'}<Trash2 size={20}/></button></section>}
      <section><button className="prefRow" disabled={busy} onClick={()=>current.launchable?run('details'):system('apps')}>
        <span>Управление в Windows<small>{current.kind==='package'?'Параметры пакета':'Список установленных программ'}</small></span><ArrowUpRight size={18}/></button></section>
    </>}</div>;
  return <div className="appBrowse">{header}
    <div className="prefSearch"><Search size={17}/><input value={query} aria-label="Поиск приложений" placeholder="Поиск приложений"
      onChange={e=>{before.current=0;type(e.target.value)}}/>{query&&<button aria-label="Очистить" onClick={()=>type('')}><X size={17}/></button>}</div>
    <button className="prefRow appSort" onClick={()=>show({sort:true})} aria-label="Фильтр и сортировка">
      <span>{filters[filter]} · {rows.length}<small>{sorting[sort]}</small></span><ArrowDownWideNarrow size={20}/></button>
    {result.partial&&<p>Windows предоставила неполные сведения.</p>}
    {sort!=='name'&&<p>Приложения без данных в конце списка.</p>}
    <section ref={list}>{rows.map(item=><div className="prefLine" key={item.id}>
      <button className="prefRow appLine" onClick={()=>show({appId:item.id})} data-emblem={item.launchable?item.id:undefined}>
        <Emblem item={item} icon={icons[item.id]}/><span>{item.name}<small>{sort==='stamp'&&item.stamp?date(item.stamp):item.bytes?size(item.bytes):kinds[item.kind]}</small></span><ChevronRight size={17}/>
      </button>
    </div>)}</section>
    {!rows.length&&<p>Совпадений нет.</p>}
    <section><button className="prefRow" onClick={()=>system('apps')}>Все приложения в Windows<ArrowUpRight size={18}/></button></section>
  </div>;
}
