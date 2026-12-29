import {holdDelay,touchContext} from './touchTiming.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import useNoticeLift from './useNoticeLift';
import RepeatNotices from './RepeatNotices';
import {floatPrefs,repeatPrefs} from './noticeRepeat.mjs';
import NoticeArchive from './NoticeArchive';
import {FocusHint} from './FocusMode';
import QuietPage from './QuietPage';
import {useQuiet} from './useQuiet';
import {orderPrefs,arrangeNotices} from './noticeOrder.mjs';
import {visibleDuringQuiet} from './quiet.mjs';
import {ArrowLeft,CircleMinus,Bell,ChevronDown,ChevronUp,Settings,SlidersHorizontal,X,ChevronRight,Check,BellRing,AlarmClock,Clock3} from 'lucide-react';
import {FileActivity,useFileActivity} from './FileActivity';
import {RecordingNotice,useRecording} from './RecordingNotice';
import {usePanelSwipe,suppressRelease} from './usePanelSwipe';
import {dismissKeys} from './TouchKeyboard';
import {AppMark} from './Organize';
import {useHiddenApps} from './HiddenApps';

const api=window.androidShell;
const prefKey='tablet.notifications';
const choices=[
  ['snooze','Кнопка «Отложить»',[['on','Показывать'],['off','Скрыть']]],
  ['icons','Значки в строке состояния',[['all','Все'],['three','Три последних'],['count','Число'],['off','Нет']]],
  ['badges','Индикаторы на значках',[['count','Число'],['dot','Точка'],['off','Нет']]],
  ['groups','Группировка',[['app','По приложениям'],['time','По времени']]]
];
function preferences(){
  let data;
  try{data=JSON.parse(localStorage.getItem(prefKey))}catch{}
  const hidden=Array.isArray(data?.hidden)?data.hidden.filter(k=>typeof k==='string'):[];
  return {...orderPrefs(data),repeat:repeatPrefs(data?.repeat),floating:floatPrefs(data?.floating),hidden,preview:data?.preview===true,...Object.fromEntries(choices.map(([key,,options])=>[key,options.some(([v])=>v===data?.[key])?data[key]:options[0][0]]))};
}
export function useNoticePrefs(){
  const [prefs,set]=useState(preferences);
  useEffect(()=>{
    const sync=e=>{if(!e.key||e.key===prefKey)set(preferences())};
    window.addEventListener('storage',sync);
    window.addEventListener(prefKey,sync);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener(prefKey,sync)};
  },[]);
  return prefs;
}
function choose(key,value){
  localStorage.setItem(prefKey,JSON.stringify({...preferences(),[key]:value}));
  window.dispatchEvent(new Event(prefKey));
}
export function toggleBadge(key){
  const {hidden}=preferences();
  choose('hidden',hidden.includes(key)?hidden.filter(k=>k!==key):[...hidden,key]);
}
export function StatusIcons({items,mode}){
  if(!items.length||mode==='off')return null;
  const total=items.reduce((n,a)=>n+a.count,0);
  const limit=mode==='three'?3:items.length;
  return <span className="statusApps" aria-label={'Уведомлений '+total}>
    {mode==='count'?<b>{total}</b>:items.slice(0,limit).map((item,i)=><AppMark item={item} key={i}/>)}
    {mode==='three'&&items.length>3&&<i/>}
  </span>;
}
function groupItems(items,mode){
  const groups=new Map();
  for(const n of items){
    const key=mode==='time'?n.token:n.source||n.appKey||n.name||n.token;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(n);
  }
  return [...groups.values()];
}

function LaterSheet({item,busy,cancel,save}){
  const [delay,select]=useState(60);
  const ref=useRef();
  React.useLayoutEffect(()=>{
    const node=ref.current;node.showModal();
    node.querySelector('[aria-checked=true]')?.focus();
    return ()=>node.close();
  },[]);
  return <dialog ref={ref} className="laterSheet" aria-labelledby="laterTitle" onCancel={e=>{e.preventDefault();cancel()}}
    onClick={e=>{if(e.target===e.currentTarget)cancel()}}>
    <div><header><AppMark item={item}/><h2 id="laterTitle">Отложить уведомление</h2></header>
    <div role="radiogroup" aria-label="Напомнить через">
      {[[15,'15 минут'],[30,'30 минут'],[60,'1 час'],[120,'2 часа']].map(([value,label])=>
        <button key={value} role="radio" data-minutes={value} aria-checked={delay===value} onClick={()=>select(value)}><i/>{label}</button>)}
    </div>
    <footer><button onClick={cancel}>Отмена</button><button disabled={busy} onClick={()=>save(delay)}>Сохранить</button></footer>
    </div>
  </dialog>;
}

const importance=[['high','Важные'],['normal','Обычные'],['low','Свёрнутые']];
function SenderRank({source,prefs}){
  const level=prefs.rank[source]||'normal';
  return <section className="rankChoice">
    <h2>Приоритет уведомлений</h2>
    <div role="group" aria-label="Приоритет уведомлений">
      {importance.map(([key,name])=><button key={key} aria-pressed={level===key} data-rank={key} onClick={()=>{
        const rank=preferences().rank;
        if(key==='normal')delete rank[source];else rank[source]=key;
        choose('rank',rank);
      }}>{name}{level===key&&<Check size={18}/>}</button>)}
    </div>
    <small>{level==='low'?(prefs.fold?'В группе внизу шторки':'Включите фильтр свёрнутых уведомлений, чтобы собрать их внизу'):
      level==='high'?(prefs.order==='priority'?'Показываются первыми':'Для показа вверху выберите сортировку по приоритету'):'Показываются в общем списке'}</small>
  </section>;
}

function NoticeOrder({prefs,back,Key,senders}){
  return <div className="noticeSettings noticeOrder">
    <header><Key title="Назад к настройкам уведомлений" onClick={back}><ArrowLeft/></Key><strong>Сортировка и фильтры</strong></header>
    <section><h2>Сортировка уведомлений</h2>
      <div role="group" aria-label="Сортировка уведомлений">
        {[['time','По времени'],['priority','По приоритету']].map(([key,label])=>
          <button key={key} aria-pressed={prefs.order===key} data-order={key} onClick={()=>choose('order',key)}>{label}{prefs.order===key&&<Check size={18}/>}</button>)}
      </div>
    </section>
    <button onClick={senders} className="windowsNotices rankSenders">Приоритет приложений<ChevronRight size={18}/></button>
    <section><h2>Фильтр уведомлений</h2>
      <div className="ownerPref">
        {[['old','Старые уведомления','Полученные более трёх дней назад'],['fold','Свёрнутые уведомления','От выбранных вами приложений']].map(([key,name,hint])=>
          <button key={key} data-filter={key} role="switch" aria-checked={prefs[key]} onClick={()=>choose(key,!prefs[key])}>
            <span>{name}<small>{hint}</small></span><i/>
          </button>)}
      </div>
      <small>Эти уведомления собираются внизу шторки. Важные остаются в основном списке.</small>
    </section>
  </div>;
}

const senderFilters=[['all','Все'],['recent','Недавние'],['frequent','Частые'],['off','Отключены']];
function SenderFilter({filter,select,open,set}){
  const trigger=useRef(),cover=useRef();
  React.useLayoutEffect(()=>{
    if(!open)return;
    const bounds=cover.current.getBoundingClientRect();
    const y=trigger.current.getBoundingClientRect().top-bounds.top;
    cover.current.style.setProperty('--filterTop',Math.round(y)+'px');
    const old=trigger.current;
    return ()=>old?.focus({preventScroll:true});
  },[open]);
  return <div className="senderFilter">
    <button ref={trigger} className="filterTrigger" data-current={filter} aria-label="Фильтр приложений" aria-haspopup="menu" aria-expanded={open}
      onClick={()=>{dismissKeys();set(!open)}}>{senderFilters.find(([id])=>id===filter)?.[1]}<ChevronDown size={18}/></button>
    {open&&<div ref={cover} className="filterCover" onClick={e=>{if(e.target===e.currentTarget)set(false)}}>
      <div className="noticeFilters" role="menu" aria-label="Отправители">
        {senderFilters.map(([key,name])=><button key={key} data-filter={key} role="menuitemradio"
          aria-checked={filter===key} aria-label={name} onClick={()=>{select(key);set(false)}}>
          {name}{filter===key&&<Check size={18}/>}</button>)}
      </div>
    </div>}
  </div>;
}
function SenderList({floating,senders,blocked,repeats,toggle,back,Key,busy,rank,pick,resume,items,filterMenu,setFilterMenu}){
  const [known,set]=useState(null),[filter,select]=useState(resume?.filter||'all'),[query,type]=useState(resume?.query||'');
  const list=useRef(),search=useRef(),restore=useRef(resume?.top||0);
  const [stats,report]=useState(null);
  useEffect(()=>{
    if(filter!=='frequent'){report(null);return}
    let live=true;
    api.notifications({action:'history',op:'frequency'}).then(res=>{
      if(live)report(res?.status==='ok'?res:{enabled:false});
    }).catch(()=>{if(live)report({enabled:false})});
    return ()=>{live=false};
  },[filter,items]);
  const counts={...stats?.counts};
  if(filter==='frequent'){
    const cutoff=Date.now()-86400000;
    for(const n of items||[])if(n.source&&n.time>=cutoff)counts[n.source]=(counts[n.source]||0)+1;
  }
  React.useLayoutEffect(()=>{
    if(known&&(filter!=='frequent'||stats)&&restore.current){list.current.scrollTop=restore.current;restore.current=0}
  },[known,filter,stats]);
  const details=({source,appKey,name,icon})=>{
    const top=list.current.scrollTop;
    dismissKeys();
    pick({source,appKey,name,icon,registered:known?.some(n=>n.source===source)},{filter,query,top});
  };
  const [hidden]=useHiddenApps();
  useEffect(()=>{
    let live=true;
    api.notifications({action:'sources'}).then(data=>{if(live)set(data?.sources||[])}).catch(()=>{if(live)set([])});
    return ()=>{live=false};
  },[]);
  const all=new Map((known||[]).map(n=>[n.source,n]));
  const registered=floating?new Map(all):null;
  for(const [key,item] of senders)all.set(key,{...all.get(key),...item});
  const muted=new Set(blocked.map(n=>n.source));
  const rows=[...all.values()].filter(n=>{
    if(floating&&!registered.get(n.source)?.appKey)return false;
    if(n.appKey&&hidden.has(n.appKey))return false;
    if(filter==='off'&&!muted.has(n.source)||filter==='recent'&&!n.token||
       filter==='frequent'&&(!counts[n.source]||muted.has(n.source)))return false;
    return (n.name||'').toLowerCase().includes(query.trim().toLowerCase());
  });
  if(filter==='frequent')rows.sort((a,b)=>counts[b.source]-counts[a.source]||(b.time||0)-(a.time||0)||a.name.localeCompare(b.name,'ru'));
  else if(filter!=='recent')rows.sort((a,b)=>(a.name||'').localeCompare(b.name||'','ru'));
  else rows.sort((a,b)=>b.time-a.time);
  return <div className="noticeSettings senderList" ref={list}>
    <header><Key title="Назад к настройкам уведомлений" onClick={back}><ArrowLeft/></Key><strong>{floating?'Выбранные приложения':repeats?'Приложения для повтора':rank?'Приоритет приложений':'Уведомления приложений'}</strong></header>
    <p>{floating?'Включите плавающие значки для нужных приложений. Доступны зарегистрированные отправители Windows.':repeats?'Выберите приложения для напоминаний. Для отключённых уведомлений повтора нет.':rank?'Выберите приложение, чтобы изменить приоритет уведомлений.':'Коснитесь названия для настройки уведомлений. Переключатель управляет их показом в оболочке.'}</p>
    <div className="senderSearch">
      <input ref={search} type="search" aria-label="Поиск отправителей" placeholder="Поиск" spellCheck={false} value={query} onChange={e=>type(e.target.value)}/>
      {query&&<button aria-label="Очистить поиск" onMouseDown={e=>e.preventDefault()} onClick={()=>{type('');search.current?.focus()}}><X size={18}/></button>}
    </div>
    <SenderFilter {...{filter,select}} open={filterMenu} set={setFilterMenu}/>
    {filter==='frequent'&&<small className="senderPeriod">{stats?.enabled?'За 24 часа, включая историю уведомлений':'За 24 часа · доступные уведомления Windows'}</small>}
    <div className="ownerPref">
      {rows.map(n=>repeats?<button className="repeatSender" key={n.source} role="switch" aria-label={(floating?'Плавающий значок · ':'Повтор · ')+n.name}
        disabled={busy||muted.has(n.source)&&!repeats.includes(n.source)}
        aria-checked={repeats.includes(n.source)} onClick={()=>toggle(n)}>
        <AppMark item={n}/><span>{n.name}{muted.has(n.source)&&<small>Уведомления отключены</small>}</span><i/>
      </button>:rank?<button className="rankSender" key={n.source} onClick={()=>details(n)}>
        <AppMark item={n}/><span>{n.name}<small>{importance.find(([key])=>key===rank[n.source])?.[1]||'Обычные'}</small></span>{filter==='frequent'&&<b className="senderCount">{counts[n.source]}</b>}<ChevronRight size={18}/>
      </button>:<div className="senderRow" key={n.source}>
        <button className="senderName" aria-label={'Настройки уведомлений · '+n.name} onClick={()=>details(n)}>
          <AppMark item={n}/><span>{n.name}</span>
          {filter==='frequent'&&<b className="senderCount">{counts[n.source]}</b>}
        </button>
        <button className="senderToggle" role="switch" aria-label={'Уведомления · '+n.name} aria-checked={!muted.has(n.source)}
          disabled={busy} onClick={()=>toggle(n)}><i/></button>
      </div>)}
    </div>
    {!rows.length&&<p role="status">{!known||filter==='frequent'&&!stats?'Загрузка…':query?'Ничего не найдено':filter==='off'?'Нет отключённых приложений':filter==='recent'?'Нет недавних уведомлений':filter==='frequent'?'Нет уведомлений за 24 часа':'Нет доступных приложений'}</p>}
  </div>;
}

function NoticeCard({item,stack,lift,expandGroup,collapseGroup,dismiss,launch,manage,snooze,busy,clock,day}){
  const [expanded,expand]=useState(false);
  const start=useRef(),skip=useRef(false),hold=useRef(),card=useRef();
  const date=new Date(item.time),grouped=stack.length>1;
  const reset=()=>{
    if(start.current)lift.stretch.forget(card.current);
    start.current=null;clearTimeout(hold.current);
    if(card.current){card.current.style.transform='';card.current.style.opacity='';card.current.style.transition='';}
  };
  useEffect(()=>{
    const node=card.current;
    return ()=>{clearTimeout(hold.current);lift.stretch.forget(node);if(lift.current.current?.card===node)lift.cancel()};
  },[]);
  return <article className={'noticeCard'+(grouped?' stacked':'')+(busy?' dismissing':'')} ref={card}
    onPointerDown={e=>{
      if(e.isPrimary===false||e.button!==0||busy||e.target.closest('.key,.noticeActions'))return;
      skip.current=false;start.current={x:e.clientX,y:e.clientY,sx:e.screenX,sy:e.screenY,id:e.pointerId,touch:e.pointerType==='touch'};
      e.target.setPointerCapture?.(e.pointerId);
      if(start.current.touch)lift.stretch.watch(card.current,()=>{
        const pending=!!start.current&&!skip.current;
        skip.current=true;
        if(start.current?.held)lift.cancel();
        reset();return pending;
      },dir=>{
        if(grouped){if(dir>0)expandGroup()}
        else if(dir<0&&!expanded&&collapseGroup)collapseGroup();
        else expand(dir>0);
      });
      hold.current=setTimeout(()=>{
        const s=start.current;if(!s)return;
        skip.current=true;
        if(item.canPlace){s.held=true;lift.arm(item,card.current,s)}
        else{reset();suppressRelease();manage(item)}
      },holdDelay());
    }} onContextMenu={e=>{e.preventDefault();if(e.target.closest('.noticeActions')||start.current?.touch||start.current?.held||touchContext(e))return;reset();skip.current=true;manage(item)}}
    onPointerMove={e=>{
      const s=start.current;if(!s||s.id!==e.pointerId)return;
      if(s.held){lift.move(e);return}
      const dx=e.clientX-s.x,dy=e.clientY-s.y;
      if(Math.hypot(dx,dy)>9){skip.current=true;clearTimeout(hold.current)}
      if(!skip.current||Math.abs(dx)<Math.abs(dy)*1.25)return;
      const node=card.current;
      node.style.transition='none';node.style.transform='translateX('+dx+'px)';
      node.style.opacity=Math.max(.15,1-Math.abs(dx)/300);
    }}
    onPointerCancel={()=>{skip.current=true;if(start.current?.held)lift.cancel();reset()}}
    onLostPointerCapture={()=>{if(start.current?.held)lift.cancel();reset()}}
    onPointerUp={e=>{
      const s=start.current;if(!s||s.id!==e.pointerId)return;
      if(s.held){reset();lift.release(e);return}
      const dx=e.clientX-s.x,dy=e.clientY-s.y;
      reset();
      if(Math.abs(dx)>Math.max(76,Math.abs(dy)*1.5)){
        skip.current=true;
        card.current.style.setProperty('--exit',dx>0?'105%':'-105%');
        dismiss(stack);
      }else if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)*1.5){
        suppressRelease();if(grouped)expandGroup();else expand(true);
      }
    }}>
    <button className="noticeText" aria-expanded={expanded} disabled={busy} onClick={e=>{
      if(skip.current&&e.detail!==0)return;
      if(grouped)expandGroup();
      else if(item.canOpen)launch(item);
      else expand(!expanded);
    }}>
      <AppMark item={item}/>
      <span className="noticeCopy">
        <span className="noticeSource"><span>{item.name||'Windows'}</span><time>{date.toDateString()===new Date().toDateString()?clock(date):day(date)}</time></span>
        {item.title&&<strong>{item.title}</strong>}
        {item.body&&<span className="noticeBody">{item.body}</span>}
      </span>
    </button>
    <button className="key noticeExpand" aria-label={grouped?'Развернуть группу':expanded?'Свернуть уведомление':'Развернуть уведомление'}
      aria-expanded={expanded} disabled={busy} onClick={()=>grouped?expandGroup():expand(!expanded)}>
      {grouped&&<b>{stack.length}</b>}{expanded?<ChevronUp/>:<ChevronDown/>}
    </button>
    {expanded&&<div className="noticeActions">
      <button onClick={()=>manage(item)}>Настройки</button>
      {snooze&&<button className="noticeSnooze" aria-label="Отложить уведомление" disabled={busy} onClick={()=>snooze(item)}><BellRing size={21}/></button>}
      <button disabled={busy} onClick={()=>dismiss([item])}>Убрать</button>
    </div>}
  </article>;
}

function NoticeGroup({rows,...props}){
  const [expanded,expand]=useState(false);
  const grouped=rows.length>1&&expanded;
  return <div className={grouped?'noticeGroup opened':'noticeGroup'}>
    {grouped&&<div className="groupHead">
      <button onClick={()=>expand(false)}><ChevronUp size={18}/><span>{rows[0].name} · {rows.length}</span></button>
      <button aria-label="Очистить группу" disabled={props.busy} onClick={()=>props.dismiss(rows)}><X size={18}/></button>
    </div>}
    {(grouped?rows:[rows[0]]).map(n=><NoticeCard key={n.token} {...props} busy={props.removing.has(n.token)} item={n}
      stack={grouped?[n]:rows} expandGroup={()=>expand(true)} collapseGroup={grouped?()=>expand(false):null}/>)}
  </div>;
}

export default function Notifications({DropPreview,fromSettings,settings,close,onLaunched,switchPanel,ShadeGrip,Key,clock,day,filter,compact}){
  const prefs=useNoticePrefs(),quiet=useQuiet();
  const [data,setData]=useState(null),[error,setError]=useState(''),[options,show]=useState(fromSettings||null);
  const lift=useNoticeLift({close,error:setError,manage:show});
  const [removing,mark]=useState(new Set());
  const refresh=useRef(),pending=useRef(new Set()),seq=useRef(0),opening=useRef(false);
  const [scope,setScope]=useState(filter);
  const activity=useFileActivity(),transfer=!scope&&activity;
  const capture=useRecording(),recording=!scope&&capture;
  const [filterMenu,setFilterMenu]=useState(false);
  useEffect(()=>{if(!options?.sources)setFilterMenu(false)},[options]);
  const [expanded,expand]=useState(false);
  const [sheet,postpone]=useState(null),[later,history]=useState(false),[saving,wait]=useState(false);
  const changing=useRef(false);
  const [stamp,tick]=useState(Date.now);
  const active=(data?.items||[]).filter(n=>visibleDuringQuiet(quiet,'panel',n)&&(!scope||!n.unverifiedApp&&n.appKey===scope.id)&&!data.blocked?.some(b=>b.source===n.source));
  const rows=active.filter(n=>!(n.until>stamp));
  const {main,filtered}=arrangeNotices(rows,prefs,stamp,!!scope);
  const clearable=(expanded?rows:main).filter(n=>!n.keepOnClear);
  useEffect(()=>{if(!filtered.length)expand(false)},[filtered.length]);
  const sleeping=active.filter(n=>n.until>stamp).sort((a,b)=>a.until-b.until);
  const next=sleeping[0]?.until;
  useEffect(()=>{
    if(!next){history(false);return;}
    const timer=setTimeout(()=>{tick(Date.now());refresh.current?.();},Math.max(0,next-Date.now()+10));
    return ()=>clearTimeout(timer);
  },[next,stamp]);
  const senders=new Map();
  for(const n of data?.items||[])if(n.source&&(!senders.has(n.source)||senders.get(n.source).time<n.time))senders.set(n.source,n);
  const blocked=data?.blocked||[];
  for(const n of blocked)senders.set(n.source,n);
  const off=source=>blocked.some(n=>n.source===source);
  useEffect(()=>{
    if(fromSettings?.quiet)return;
    let loading=false,queued=false,defer;
    const held=new Set();
    const down=e=>{if(e.target.closest?.('.noticeCard'))held.add(e.pointerId)};
    const up=e=>held.delete(e.pointerId);
    const busy=()=>held.size||lift.current.current;
    const load=refresh.current=async()=>{
      if(refresh.current!==load)return;
      clearTimeout(defer);
      if(loading){queued=true;return;}
      if(pending.current.size||changing.current)return; // actions refresh on completion
      if(busy()){defer=setTimeout(load,180);return;}
      const req=++seq.current;loading=true;queued=false;
      const result=await api.notifications().catch(()=>null);
      loading=false;
      if(refresh.current!==load)return;
      if(req===seq.current&&!busy()){
        tick(Date.now());setData(result||{status:'error'});
      }
      if(queued||req!==seq.current||busy())load();
    };
    document.addEventListener('pointerdown',down,true);
    document.addEventListener('pointerup',up,true);
    document.addEventListener('pointercancel',up,true);
    const unsubscribe=api.onNotificationsChanged?.(load);
    load();
    const timer=setInterval(load,10000);
    return ()=>{
      seq.current++;clearInterval(timer);clearTimeout(defer);refresh.current=null;
      unsubscribe?.();
      document.removeEventListener('pointerdown',down,true);
      document.removeEventListener('pointerup',up,true);
      document.removeEventListener('pointercancel',up,true);
    };
  },[]);
  useEffect(()=>{
    if(options?.archive||options?.quiet||(!options&&!scope&&!sheet&&!later&&!expanded))return;
    const back=e=>{
      e.preventDefault();
      if(filterMenu)setFilterMenu(false);
      else if(sheet)postpone(null);
      else if(later)history(false);
      else if(options?.parent)show(options.parent);
      else if(options?.sources&&!fromSettings)show({});
      else if(options)fromSettings?close():show(null);
      else if(expanded)expand(false);
      else setScope(null);
    };
    window.addEventListener('shade-back',back);
    return ()=>window.removeEventListener('shade-back',back);
  },[options,scope,sheet,later,expanded,fromSettings,filterMenu]);
  const amend=async(command,onSuccess)=>{
    if(changing.current||pending.current.size)return;
    changing.current=true;wait(true);seq.current++;setError('');
    const result=await api.notifications(command).catch(()=>null);
    changing.current=false;
    if(!refresh.current)return;
    wait(false);
    if(result?.status==='ok')onSuccess(result);
    else setError('Не удалось изменить уведомление');
    refresh.current();
  };
  const defer=(item,minutes)=>amend({action:'snooze',token:item.token,minutes},result=>{
    setData(d=>({...d,items:d.items.map(n=>n.token===item.token?{...n,until:result.until}:n)}));
    tick(Date.now());postpone(null);
  });
  const toggleSource=item=>{
    const source=item.source,enable=off(source);
    const sender=senders.get(source);
    amend(enable?{action:'enable',source}:sender?.token?{action:'mute',token:sender.token}:{action:'disable',source},()=>{
      setData(d=>({...d,blocked:enable?blocked.filter(n=>n.source!==source):[...blocked,{name:item.name,source}]}));
    });
  };
  const dismiss=async (list,action='dismiss')=>{
    if(changing.current)return;
    const tokens=list.map(n=>n.token).filter(t=>!pending.current.has(t));
    if(!tokens.length)return;
    seq.current++;
    tokens.forEach(t=>pending.current.add(t));mark(new Set(pending.current));setError('');
    const [result]=await Promise.all([api.notifications({action,tokens}).catch(()=>null),new Promise(done=>setTimeout(done,185))]);
    if(!refresh.current)return;
    tokens.forEach(t=>pending.current.delete(t));mark(new Set(pending.current));
    const removed=new Set(result?.removed||[]);
    setData(d=>({...d,items:d.items?.filter(n=>!removed.has(n.token))}));
    if(removed.size<tokens.length)setError('Некоторые уведомления не удалось убрать');
    refresh.current();
  };
  const launch=async item=>{
    if(opening.current)return;
    opening.current=true;setError('');
    const result=await api.notifications({action:'open',token:item.token}).catch(()=>null);
    opening.current=false;
    if(!refresh.current)return;
    if(result?.status==='ok')close();
    else setError('Не удалось открыть приложение');
  };
  const now=new Date(stamp);
  const cards=list=>groupItems(list,prefs.groups).map(group=><NoticeGroup key={prefs.groups==='time'?group[0].token:group[0].source||group[0].appKey||group[0].name||group[0].token}
      rows={group} lift={lift} snooze={prefs.snooze==='on'?postpone:null} {...{dismiss,launch,clock,day,removing}} manage={show} busy={!!removing.size||saving}/>);
  const filteredApps=groupItems(filtered,'app').slice(0,3);
  const returnToParent=()=>options.parent?show(options.parent):fromSettings?close():show(null);
  const swipe=usePanelSwipe({close,switchPanel,enabled:!options&&!sheet&&!later,expand:compact?switchPanel:null});
  return <section {...swipe} data-moving={!!lift.preview||undefined} className="inbox glass" role="dialog" aria-label="Уведомления">
    <ShadeGrip {...{close,switchPanel}} expand={compact&&!options?switchPanel:null}/>
    {lift.preview&&createPortal(<DropPreview drop={lift.preview}/>,document.body)}
    {sheet&&<LaterSheet item={sheet} busy={saving} cancel={()=>postpone(null)} save={minutes=>defer(sheet,minutes)}/>}
    {error&&<small role="status">{error}</small>}
    {options?.archive?<NoticeArchive {...{Key,clock,onLaunched}} back={()=>options.parent?returnToParent():close()}/>:options?.quiet?<QuietPage quiet={quiet} settings={settings} back={returnToParent}/>:later?<div className="noticeSettings deferredNotices">
      <header><Key title="Назад к уведомлениям" onClick={()=>history(false)}><ArrowLeft/></Key><strong>Отложенные</strong></header>
      {sleeping.map(n=><div className="sleeping" key={n.token}>
        <AppMark item={n}/><div><strong>{n.name}</strong><span>{n.title||n.body}</span><time>До {clock(new Date(n.until))}</time></div>
        <button disabled={saving} onClick={()=>defer(n,0)}>Вернуть</button>
      </div>)}
    </div>:options?.floating?<div className="noticeSettings noticeOrder repeatNotices">
      <header><Key title="Назад" onClick={returnToParent}><ArrowLeft/></Key><strong>Плавающие уведомления</strong></header>
      <section><div className="ownerPref">
        <button role="switch" aria-checked={prefs.floating.enabled} aria-label="Умные всплывающие окна"
          onClick={()=>choose('floating',{...prefs.floating,enabled:!prefs.floating.enabled})}>
          <span>Умные всплывающие окна<small>При новом уведомлении поверх экрана появится значок приложения.</small></span><i/>
        </button>
      </div></section>
      <button className="windowsNotices repeatSenders" onClick={()=>show({sources:true,floatApps:true,parent:options})}>
        <span>Выбранные приложения<small>{prefs.floating.selected.length?'Выбрано · '+prefs.floating.selected.length:'Выберите приложения'}</small></span><ChevronRight size={18}/>
      </button>
      <section><small>Коснитесь значка, чтобы открыть приложение во всплывающем окне. Чтобы убрать значок, перетащите его на крестик внизу. Уведомление останется в шторке.</small>
        <small>Показ приостанавливается в режиме «Не беспокоить» и во время фокусировки.</small></section>
    </div>:options?.repeat?<RepeatNotices Key={Key} back={returnToParent} value={prefs.repeat}
      change={value=>choose('repeat',value)} apps={()=>show({sources:true,repeats:true,parent:options})}/>:options?.arrange?<NoticeOrder {...{prefs,Key}} back={returnToParent} senders={()=>show({sources:true,priorities:true,parent:options})}/>:
    options?.rankItem?<div className="noticeSettings">
      <header><Key title="Назад к приложениям" onClick={returnToParent}><ArrowLeft/></Key><strong>Уведомления</strong></header>
      <div className="noticeOwner"><AppMark item={options.rankItem}/><strong>{options.rankItem.name}</strong></div>
      <SenderRank source={options.rankItem.source} prefs={prefs}/>
    </div>:options?.sources?<SenderList items={data?.items} {...{senders,blocked,Key,filterMenu,setFilterMenu}} rank={options.priorities?prefs.rank:null} resume={options.resume}
      pick={(item,resume)=>show({...(options.priorities?{rankItem:item}:item),parent:{...options,resume}})}
      floating={!!options.floatApps} repeats={options.floatApps?prefs.floating.selected:options.repeats?prefs.repeat.selected:null}
      toggle={options.repeats||options.floatApps?({source})=>{
        const key=options.floatApps?'floating':'repeat';
        const {selected}=prefs[key];
        choose(key,{...prefs[key],selected:selected.includes(source)?selected.filter(k=>k!==source):[...selected,source]});
      }:toggleSource} back={returnToParent} busy={saving||!!removing.size}/>:options?<div className={'noticeSettings'+(options.name?' senderDetails':'')}>
      <header><Key title={options.parent?.sources?'Назад к приложениям':fromSettings?'Назад в настройки':'Назад к уведомлениям'} onClick={returnToParent}><ArrowLeft/></Key><strong>Уведомления</strong></header>
      {options.name&&<div className="noticeOwner"><AppMark item={options}/><strong>{options.name}</strong></div>}
      {options.appKey&&<div className="ownerPref"><button role="switch" aria-checked={!prefs.hidden.includes(options.appKey)}
        onClick={()=>toggleBadge(options.appKey)}>
        Индикатор на значке приложения<i/></button></div>}
      {options.source&&<div className="ownerPref"><button role="switch" aria-checked={!off(options.source)}
        disabled={saving||!!removing.size||!options.registered&&!senders.has(options.source)} onClick={()=>toggleSource(options)}>
        Показывать в оболочке<i/></button></div>}
      {options.source&&<SenderRank source={options.source} prefs={prefs}/>}
      {!options.name&&<><button className="windowsNotices noticeSenders" onClick={()=>show({sources:true,parent:options})}>Уведомления приложений<ChevronRight size={18}/></button>
      <button className="windowsNotices orderEntry" onClick={()=>show({arrange:true,parent:options})}>Сортировка и фильтры<ChevronRight size={18}/></button>
      <button className="windowsNotices archiveEntry" onClick={()=>show({archive:true,parent:options})}>История уведомлений<ChevronRight size={18}/></button>
      <button className="windowsNotices quietEntry" onClick={()=>show({quiet:true,parent:options})}>Не беспокоить<ChevronRight size={18}/></button>
      <button className="windowsNotices floatingEntry" onClick={()=>show({floating:true,parent:options})}>Плавающие уведомления<ChevronRight size={18}/></button>
      <button className="windowsNotices repeatEntry" onClick={()=>show({repeat:true,parent:options})}>Повтор уведомлений<ChevronRight size={18}/></button>
      {choices.map(([key,label,items])=><section key={key}>
        <h2>{label}</h2>
        <div role="group" aria-label={label}>{items.map(([value,name])=>
          <button key={value} data-pref={key+'-'+value} aria-pressed={prefs[key]===value} onClick={()=>choose(key,value)}>
            {name}{prefs[key]===value&&<Check size={18}/>}
          </button>)}</div>
          {key==='badges'&&<div className="ownerPref previewPref"><button role="switch" aria-label="Уведомления на значках"
            aria-checked={prefs.preview&&prefs.badges!=='off'} disabled={prefs.badges==='off'} onClick={()=>choose('preview',!prefs.preview)}>
            <span>Уведомления на значках<small>Удерживайте значок, чтобы прочитать уведомление в меню приложения.</small></span><i/></button></div>}
        </section>)}</>}
      <button className="windowsNotices" onClick={()=>settings('notifications',options.source)}>Уведомления Windows<ChevronRight size={18}/></button>
    </div>:<>
      <header>
        <div className="quickTime"><strong>{clock(now)}</strong><span>{day(now)}</span></div>
        <div className="grow"/>
        {!!sleeping.length&&<Key title="Отложенные уведомления" kind="sleepBell" onClick={()=>history(true)}><AlarmClock size={22}/><b>{sleeping.length}</b></Key>}
        <Key title="Быстрые настройки" onClick={switchPanel}><SlidersHorizontal/></Key>
        <Key title="Настройки уведомлений" onClick={()=>show({})}><Settings size={22}/></Key>
        <Key title="Закрыть уведомления" onClick={close}><X size={22}/></Key>
      </header>
      {compact}
      <FocusHint state={quiet.focus} settings={settings}/>
      {quiet.active&&<button className="quietHint" onClick={()=>show({quiet:true,parent:null})}>
        <CircleMinus size={20}/>Не беспокоить{quiet.expires?' до '+clock(new Date(quiet.expires)):''}<ChevronRight size={17}/>
      </button>}
      {scope&&<div className="noticeScope"><strong>{scope.name}</strong><button onClick={()=>setScope(null)}>Показать все</button></div>}
      {rows.length||recording||transfer?<div className="noticeList">
        {recording&&<RecordingNotice key={recording.token} live={recording}/>}
        {transfer&&<FileActivity key={transfer.token} state={transfer} close={onLaunched||close}/>}
        {(recording||transfer)&&data&&data.status!=='ok'&&<div className="noticeEmpty">
          {data.status==='denied'?'Windows ограничила доступ к уведомлениям':'Не удалось загрузить уведомления'}
          <button onClick={()=>refresh.current?.()}>Повторить</button>
        </div>}
        {cards(main)}
        {!!filtered.length&&<section className="noticeFold">
          <button className="foldToggle" disabled={!!removing.size||saving} aria-expanded={expanded} onClick={()=>expand(!expanded)}>
            <span className="foldIcons">{filteredApps.map(([item])=><AppMark item={item} key={item.token}/>)}</span>
            <span>Другие уведомления</span><b>{filtered.length}</b>{expanded?<ChevronUp size={18}/>:<ChevronDown size={18}/>}
          </button>
          {expanded&&<div className="foldContent">{cards(filtered)}</div>}
        </section>}
      </div>:<div className="noticeEmpty" role="status">
        {sleeping.length?<Clock3 size={32}/>:<Bell size={32}/>}
        {!data?'Загрузка…':data.status==='ok'?sleeping.length?'Все уведомления отложены':'Нет уведомлений':data.status==='denied'?'Windows ограничила доступ к уведомлениям':'Не удалось загрузить уведомления'}
        {!!sleeping.length&&<button onClick={()=>history(true)}>Отложенные · {sleeping.length}</button>}
        {data&&data.status!=='ok'&&<button onClick={()=>refresh.current?.()}>Повторить</button>}
      </div>}
      <div className="noticeFooter">
        <button className="inboxPrefs" onClick={()=>show(scope?{...scope,appKey:scope.id}:{})}>Настройки уведомлений</button>
        <button className="clearNotices" disabled={!clearable.length||!!removing.size||saving} onClick={()=>dismiss(clearable,'clear')}>Очистить</button>
      </div>
    </>}
    <div className="inboxBottom"><ShadeGrip {...{close,switchPanel}}/></div>
  </section>;
}
