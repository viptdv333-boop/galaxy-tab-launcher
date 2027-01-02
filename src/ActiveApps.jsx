import React,{useEffect,useState,useRef} from 'react';
import {ChevronLeft,ChevronRight,Lock,Trash2,X,RefreshCw,SquareArrowOutUpRight} from 'lucide-react';
import {useNoticePrefs,toggleBadge} from './Inbox';
import './active-apps.css';

import {protectedIds,syncKept} from './keptWindows.mjs';
function plural(n,a,b,c){
  return n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c);
}
const amount=n=>plural(n,'окно','окна','окон');
export const activeTitle=n=>plural(n,'активное приложение','активных приложения','активных приложений');
export function groupApps(items,apps,previews){
  const groups=new Map(),catalog=new Map(apps.map(a=>[a.id,a]));
  for(const w of items||[]){
    const appKey=w.appKey||w.system;
    const key=appKey||w.family||w.id;
    if(!groups.has(key)){
      const app=catalog.get(appKey);
      const image=w.icon||previews[w.id.split('-')[0]]?.icon;
      groups.set(key,{key,rows:[],app:app||{id:w.system||w.id,name:w.name||w.title,icon:image},known:!!app});
    }
    groups.get(key).rows.push(w);
  }
  return [...groups.values()];
}
function Sheet({title,back,children,icon=false}){
  return <div className="activityDim" onClick={e=>{if(e.target===e.currentTarget)back()}}>
    <section className="activitySheet" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        {icon&&<button aria-label="Назад" onClick={back}><ChevronLeft/></button>}
        <strong title={title}>{title}</strong>
        {!icon&&<button aria-label="Закрыть список" onClick={back}><X/></button>}
      </header>
      {children}
    </section>
  </div>;
}
export function RecentSettings({enabled,change,back}){
  return <Sheet title="Настройки недавних приложений" back={back} icon>
    <div className="activityScroll">
      <button className="radioToggle" role="switch" aria-checked={enabled}
        onClick={()=>change(!enabled)}>Рекомендуемые приложения<i/></button>
      <p>Под карточками появятся до четырёх приложений, которые вы открываете чаще всего. Скрытые и закреплённые приложения не предлагаются.</p>
      <p>Удерживайте значок и перетащите его к краю экрана, чтобы выбрать второе приложение. Отпустите в центре, чтобы открыть приложение во всплывающем окне.</p>
      <p>При разделении экрана под недавними окнами появятся часто используемые приложения.</p>
      <p>История рекомендаций очищается при выключении этой функции или перезапуске оболочки.</p>
    </div>
  </Sheet>;
}
export function AppDetails({group,Icon,api,focus,back,pending=new Set(),launch,remove,knownState=true,notify}){
  const {app,rows,known}=group;
  const preferences=useNoticePrefs();
  return <Sheet title="О приложении" back={back} icon>
    <div className="activityScroll">
      <div className="activityHead"><Icon app={app}/><strong>{app.name}</strong>
        <small>{!knownState?'Список окон недоступен':rows.length?amount(rows.length):'Нет открытых окон'}</small>
      </div>
      {known&&api.preferences&&<button className="radioToggle" onClick={async()=>{
        if(await api.preferences('app-details',app.id).catch(()=>false))back();
        else notify('Не удалось открыть сведения о приложении');
      }}>Сведения и настройки<ChevronRight size={18}/></button>}
      {known&&<button role="switch" aria-checked={!preferences.hidden.includes(app.id)}
        className="radioToggle" onClick={()=>{try{toggleBadge(app.id)}catch{notify('Не удалось сохранить настройку')}}}>
        Индикатор на значке приложения<i/>
      </button>}
      {!!rows.length&&<div className="appWindowRows">
        {rows.map(w=><button key={w.id} disabled={pending.has(w.id)} onClick={()=>focus(w)}>
          <span><strong>{w.title}</strong>
            <small>{w.desk?'Рабочий стол '+w.desk:'Недавние'}{w.minimized?' · Свёрнуто':''}</small></span>
          {protectedIds.has(w.id)&&<Lock aria-label="Защищено" size={17}/>}<ChevronRight size={20}/>
        </button>)}
      </div>}
    </div>
    <footer>
      {(launch||rows.length>0)&&<button disabled={pending.has(rows[0]?.id)} onClick={()=>rows.length?focus(rows[0]):launch(app)}>
        <SquareArrowOutUpRight/>Открыть</button>}
      {known&&app.removable&&<button onClick={()=>api.uninstall(app.id).catch(()=>notify('Не удалось открыть удаление'))}><Trash2/>{app.desktopFile?'Удалить файл':'Удалить'}</button>}
      {remove&&rows.length>0&&<button data-stop-app="" disabled={!rows.some(w=>!protectedIds.has(w.id)&&!pending.has(w.id))} onClick={()=>remove(group)}>
        <X/>Остановить</button>}
    </footer>
  </Sheet>;
}
// Both entry points confirm a snapshot. A refreshed list can contain a new
// instance under the same HWND and process id, or another window of the app.
export function confirmedWindows(snapshot,current){
  const live=new Map(current.map(w=>[w.id,w]));
  return snapshot.filter(w=>{
    const now=live.get(w.id);
    if(!now||protectedIds.has(w.id)||now.windowToken!==w.windowToken)return false;
    if((now.appKey||now.system||now.family)!==(w.appKey||w.system||w.family))return false;
    return w.windowToken||now.title===w.title;
  });
}
// Only close the instances shown when the shortcut menu was opened.
export function ShortcutClose({app,api,notify,dismiss}){
  const [windows,setWindows]=useState(null),[confirm,ask]=useState(false);
  const mounted=useRef(false),pending=useRef(false);
  useEffect(()=>{
    let live=true;
    mounted.current=true;
    api.getWindows('shortcut').then(list=>{
      if(!live||!Array.isArray(list))return;
      syncKept(list);
      setWindows(list.filter(w=>(w.appKey||w.system)===app.id&&w.windowToken&&!protectedIds.has(w.id)));
    }).catch(()=>{if(live)setWindows([])});
    return ()=>{live=false;mounted.current=false};
  },[app.id,api]);
  if(!windows?.length)return null;
  async function stop(e){
    e.stopPropagation();
    if(pending.current)return;
    if(windows.length>1&&!confirm){ask(true);return}
    pending.current=true;
    try{
      const list=await api.getWindows('shortcut');
      if(!mounted.current)return;
      if(!Array.isArray(list))throw Error();
      syncKept(list);
      const targets=confirmedWindows(windows,list);
      if(targets.length!==windows.length){dismiss();notify('Список окон изменился');return}
      const sent=await api.closeWindows(targets.map(w=>w.id),undefined,targets.map(w=>w.windowToken));
      if(mounted.current)dismiss();
      if(!Array.isArray(sent)||sent.length!==targets.length)notify('Не все окна приняли команду закрытия');
    }catch{
      if(mounted.current){dismiss();notify('Не удалось закрыть окно')}
    }finally{pending.current=false}
  }
  return <button role="menuitem" data-close-app="" onClick={stop}>
    <X/>{confirm?'Закрыть все окна':'Закрыть приложение'}
    {windows.length>1&&<span className="closeCount">{windows.length}</span>}
  </button>;
}

export function ShortcutInfo({app,api,back,Icon,launch,close,notify}){
  const [rows,set]=useState(null),[request,ask]=useState(null),[pending,mark]=useState(new Set());
  const alive=useRef(false),sending=useRef(false),sequence=useRef(0);
  const refresh=async()=>{
    const turn=++sequence.current;
    const list=await api.getWindows().catch(()=>null);
    if(!alive.current||turn!==sequence.current)return;
    if(!Array.isArray(list)){set(false);return;}
    syncKept(list);
    const next=list.filter(w=>(w.appKey||w.system)===app.id);
    set(next);return next;
  };
  useEffect(()=>{
    alive.current=true;
    refresh();
    const onFocus=()=>{if(!sending.current)refresh()};
    window.addEventListener('focus',onFocus);
    return ()=>{alive.current=false;sequence.current++;window.removeEventListener('focus',onFocus)};
  },[app.id,api]);
  useEffect(()=>{
    if(!request)return;
    const cancel=e=>{e.preventDefault();ask(null)};
    window.addEventListener('shortcut-info-back',cancel);
    return ()=>window.removeEventListener('shortcut-info-back',cancel);
  },[request]);
  const stop=()=>{
    if(sending.current)return;
    const targets=rows.filter(w=>!protectedIds.has(w.id));
    if(targets.length)ask({name:app.name,rows:targets});
  };
  const confirm=async()=>{
    if(!request||sending.current)return;
    sending.current=true;
    ask(null);mark(new Set(request.rows.map(w=>w.id)));
    try{
      const current=await refresh();
      if(!alive.current)return;
      if(!current){notify('Не удалось проверить открытые окна');return}
      const targets=confirmedWindows(request.rows,current);
      if(!targets.length){notify('Список окон изменился');return}
      const sent=await api.closeWindows(targets.map(w=>w.id),undefined,targets.map(w=>w.windowToken||null)).catch(()=>[]);
      if(!alive.current)return;
      if(!Array.isArray(sent)||sent.length!==targets.length)notify('Не все окна приняли команду закрытия');
      await new Promise(done=>setTimeout(done,260));
      if(alive.current)await refresh();
    }finally{
      sending.current=false;
      if(alive.current)mark(new Set());
    }
  };
  const focus=async w=>{
    if(await api.focusWindow(w.id).catch(()=>false))close();
    else notify('Не удалось открыть окно');
  };
  if(request)return <ConfirmStop request={request} confirm={confirm} back={()=>ask(null)}/>;
  return <AppDetails group={{app,rows:rows||[],known:true}} knownState={Array.isArray(rows)}
    {...{back,api,Icon,launch,focus,notify,pending}} remove={stop}/>;
}
export function ActivityList({groups,pending,details,stop,Icon,back,refresh}){
  const [loading,set]=useState(false);
  return <Sheet title="Активные приложения" back={back}>
    <p>Приложения с открытыми и свёрнутыми окнами на всех рабочих столах. После закрытия окон программа может остаться в трее.</p>
    <div className="activityScroll">
      {!groups.length&&<p>Нет открытых окон</p>}
      {groups.map(g=>{
        const free=g.rows.filter(w=>!protectedIds.has(w.id)),locked=g.rows.length-free.length;
        const waiting=g.rows.some(w=>pending.has(w.id));
        return <div key={g.key} className="activeEntry">
          <button aria-label={'О приложении · '+g.app.name} onClick={()=>details(g)}>
            <Icon app={g.app}/><span><strong>{g.app.name}</strong>
              <small>{amount(g.rows.length)}{locked?' · Защищено '+locked:''}</small></span>
          </button>
          <button disabled={waiting||!free.length} aria-label={'Остановить · '+g.app.name} onClick={()=>stop(g)}>
            {waiting?'Закрытие…':free.length?'Остановить':<><Lock size={14}/>Защищено</>}
          </button>
        </div>;
      })}
    </div>
    <footer><button disabled={loading} onClick={async()=>{set(true);try{await refresh()}finally{set(false)}}}><RefreshCw/>Обновить</button>
      <button onClick={back}>Готово</button></footer>
  </Sheet>;
}
export function ConfirmStop({request,back,confirm}){
  return <Sheet title={'Остановить «'+request.name+'»?'} back={back}>
    <p>Закроются только окна из списка. Приложение может запросить сохранение изменений.</p>
    <div className="activityScroll">{request.rows.map(w=><div key={w.id} className="stopTitle">{w.title}</div>)}</div>
    <footer><button onClick={back}>Отмена</button><button className="confirmStop" onClick={confirm}>Остановить</button></footer>
  </Sheet>;
}
