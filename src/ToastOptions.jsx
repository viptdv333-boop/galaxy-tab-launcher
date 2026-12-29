import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ChevronDown,Check,RefreshCw,Search,X,ArrowUpRight} from 'lucide-react';
import {AppMark} from './Organize';
import {dismissKeys} from './TouchKeyboard';
import './toast-options.css';

const filters={recent:'Недавние',all:'Все',off:'Отключены',quiet:'Без баннеров'};
const seconds=n=>n===300?'5 минут':n===60?'1 минута':n+' секунд';
const stamp=n=>n>0?new Date(n).toLocaleDateString(formatLocale(),{day:'numeric',month:'short',year:new Date(n).getFullYear()===new Date().getFullYear()?undefined:'numeric'}):'';
function Toggle({name,value,disabled,press}){
  return <button role="switch" aria-label={name} aria-checked={value===1} disabled={value<0||disabled} onClick={press}><i/></button>;
}
function ConfirmOff({cancel,apply}){
  const dialog=useRef();
  useLayoutEffect(()=>{dialog.current.showModal()},[]);
  return <dialog className="screenConfirm" aria-labelledby="disableAll" ref={dialog} onCancel={e=>{e.preventDefault();cancel()}}>
    <strong id="disableAll">Отключить уведомления Windows?</strong>
    <p>Это повлияет на все приложения, в том числе за пределами оболочки. Настройки отдельных отправителей сохранятся.</p>
    <div><button onClick={cancel}>Отмена</button><button onClick={apply}>Отключить</button></div>
  </dialog>;
}
export default function ToastOptions({toastSource,back,scroll,system,tell}){
  const [data,set]=useState(),[busy,wait]=useState(false),[error,warn]=useState('');
  const [page,go]=useState(toastSource),[menu,show]=useState(false),[confirm,ask]=useState(false);
  const [filter,select]=useState('recent'),[query,type]=useState('');
  const lock=useRef(false),position=useRef(0),live=useRef(true),search=useRef();
  const item=data?.items.find(n=>n.source===page);
  const length=page==='duration',locked=!!data?.managed,off=locked||data?.enabled!==1;
  async function request(change){
    if(lock.current)return;
    lock.current=true;wait(true);warn('');
    const get=payload=>window.androidShell.preferences('toastOptions',payload).catch(()=>null);
    try{
      const result=await get(change||{op:'read'});
      if(!live.current)return;
      if(result?.status==='ok'){
        set(result);
        if(result.enabled!==1||result.managed)ask(false);
        if(change?.field==='seconds')go('');
        if(change&&change.field!=='seconds')tell('Сохранено в Windows');
      }else{
        warn(({stale:'Настройки изменились. Проверьте текущее значение.',managed:'Настройкой управляет организация.',focus:'Вернитесь в окно настроек и повторите попытку.'})[result?.status]||
          (change?'Windows не подтвердила изменение.':'Не удалось прочитать параметры Windows.'));
        const current=change?await get({op:'read'}):null;
        if(live.current)set(current?.status==='ok'?current:null);
      }
    }finally{lock.current=false;if(live.current)wait(false)}
  }
  const change=(field,owner,after=1-owner[field])=>request({op:'set',source:owner.source||null,field,before:owner[field],after});
  useEffect(()=>{
    live.current=true;request();
    const refresh=()=>request();
    window.addEventListener('focus',refresh);
    return ()=>{live.current=false;window.removeEventListener('focus',refresh)};
  },[]);
  useEffect(()=>{
    function handle(e){
      if(confirm)ask(false);
      else if(menu)show(false);
      else if(page)go('');
      else if(query)type('');
      else return;
      e.preventDefault();
    }
    window.addEventListener('toast-options-back',handle);
    return ()=>window.removeEventListener('toast-options-back',handle);
  });
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=page?0:position.current},[page]);
  const open=key=>{dismissKeys();show(false);position.current=scroll.current?.scrollTop||0;go(key)};
  const rows=(data?.items||[]).filter(n=>(filter==='off'?n.enabled===0:filter==='quiet'?n.enabled===1&&n.banner===0:filter!=='recent'||n.time>0)&&
      n.name.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>(filter==='recent'?b.time-a.time:0)||a.name.localeCompare(b.name,'ru'));
  const more=<section><button className="prefRow" onClick={()=>system('notifications')}>Дополнительные параметры Windows<ArrowUpRight size={17}/></button></section>;
  return <>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{length?'Время показа баннеров':page?'Уведомления приложения':'Уведомления Windows'}
      <button aria-label="Обновить" onClick={()=>request()} style={{marginLeft:'auto'}} disabled={busy}><RefreshCw size={18}/></button>
    </header>
    <div className="toastOptions" onClick={e=>{if(!e.target.closest('.toastFilter'))show(false)}}>
      {error&&<p role="alert">{error}</p>}
      {!data?busy?<p>Загрузка…</p>:more:<>
        {locked&&<p>Параметрами уведомлений управляет организация.</p>}
        {length?<section role="radiogroup" aria-label="Время показа баннеров">
          {Array.from(new Set([5,7,15,30,60,300,data.seconds])).sort((a,b)=>a-b).map(n=>
            <div key={n} className="prefLine"><button className="prefRow" data-seconds={n} role="radio" aria-checked={data.seconds===n}
              disabled={busy} onClick={()=>n===data.seconds?go(''):change('seconds',data,n)}>{seconds(n)}{n===data.seconds&&<Check size={20}/>}</button></div>)}
        </section>:page?item?<>
          <div className="toastOwner"><AppMark item={item}/><strong>{item.name}</strong>
            <small>{item.suffix&&'ID '+item.suffix+' · '}{stamp(item.time)&&'Последнее уведомление · '+stamp(item.time)}</small>
          </div>
          {off&&!locked&&<p>Сначала включите уведомления Windows в общем списке.</p>}
          <section className="toastPrimary"><div className="prefLine"><span>Разрешить уведомления</span>
            <Toggle name="Разрешить уведомления" value={item.enabled} disabled={off||busy} press={()=>change('enabled',item)}/></div></section>
          <section><div className="prefLine"><span>Показывать баннеры<small>Всплывающие уведомления Windows</small></span>
            <Toggle name="Показывать баннеры" value={item.banner} disabled={off||busy||item.enabled!==1} press={()=>change('banner',item)}/></div></section>
          <p>Индикаторы и вид карточек в шторке настраиваются отдельно в разделе «Уведомления приложений».</p>{more}
        </>:<><p>Windows не нашла этого отправителя. Приложение может появиться после первого уведомления.</p>
          <section><button className="prefRow" onClick={()=>go('')}>Все отправители<ChevronRight/></button></section>{more}</>:<>
          <section className="toastPrimary"><div className="prefLine"><span>{data.enabled===1?'Включено':data.enabled===0?'Выключено':'Нет данных'}</span>
            <Toggle name="Уведомления Windows" value={data.enabled} disabled={busy||locked} press={()=>data.enabled?ask(true):change('enabled',data)}/></div></section>
          {data.seconds>0&&<section><button className="prefRow" data-toast="duration" onClick={()=>open('duration')}>
            <span>Время показа баннеров<small>{seconds(data.seconds)}</small></span><ChevronRight size={18}/></button></section>}
          <p>Параметры Windows действуют и вне оболочки. В списке могут остаться удалённые приложения. Для обновления настроек может понадобиться повторный вход.</p>
          <label className="toastSearch"><Search size={19}/><input type="search" aria-label="Поиск приложений" placeholder="Поиск" value={query}
            ref={search} onChange={e=>type(e.target.value)} spellCheck={false}/>
            {query&&<button aria-label="Очистить поиск" onClick={()=>{type('');search.current?.focus()}}><X size={18}/></button>}
          </label>
          <div className="toastFilter"><button aria-haspopup="menu" aria-expanded={menu} onClick={()=>{dismissKeys();show(!menu)}}>{filters[filter]}<ChevronDown size={16}/></button>
            {menu&&<div role="menu">{Object.entries(filters).map(([id,label])=><button key={id} data-kind={id} role="menuitemradio" aria-checked={id===filter}
              onClick={()=>{select(id);show(false)}}>{label}{id===filter&&<Check size={17}/>}</button>)}</div>}
          </div>
          <section>{rows.map(n=><div className="prefLine" key={n.source}>
            <button className="prefRow toastSender" onClick={()=>open(n.source)} aria-label={'Настройки · '+n.name}>
              <AppMark item={n}/><span>{n.name}<small>{[n.suffix&&'ID '+n.suffix,n.enabled===0?'Отключены':n.banner===0?'Без баннеров':null,filter==='recent'&&stamp(n.time)].filter(Boolean).join(' · ')}</small></span></button>
            <Toggle value={n.enabled} disabled={busy||off} name={'Уведомления · '+n.name} press={()=>change('enabled',n)}/></div>)}
            {!rows.length&&<div className="toastEmpty">Нет подходящих отправителей</div>}
          </section>{more}
        </>}
      </>}
      {confirm&&<ConfirmOff cancel={()=>ask(false)} apply={()=>{ask(false);if(data.enabled===1&&!locked)change('enabled',data,0)}}/>}
    </div>
  </>;
}
