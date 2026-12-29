import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Radio,Settings} from 'lucide-react';

const api=window.androidShell;
const empty={};
const reason=status=>({
  offline:'Нет подключения к интернету',
  busy:'Точка доступа переключается…',
  pending:'Windows ещё выполняет запрос',
  DisabledByGroupPolicy:'Общий доступ ограничен политикой Windows',
  DisabledByHardwareLimitation:'Адаптер не поддерживает общий доступ',
  WiFiDeviceOff:'Для раздачи интернета включите Wi-Fi',
  NetworkLimitedConnectivity:'Проверьте подключение к интернету'
})[status]||'Проверьте параметры точки доступа в Windows';

export function RotationLock(){
  const landscape=window.screen.width>=window.screen.height;
  return <svg className="rotationLock" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x={landscape?1.5:4.5} y={landscape?4.5:1.5} width={landscape?21:15} height={landscape?15:21} rx="3"/>
    <rect x="8.5" y="11" width="7" height="5.5" rx="1.2" fill="currentColor" stroke="none"/>
    <path d="M10 11V9.5a2 2 0 014 0V11" strokeWidth="1.6"/>
  </svg>;
}
export function useQuickState(active,view,detail,ask){
  const [state,set]=useState(null),[busy,hold]=useState(false),[error,tell]=useState('');
  const [changing,mark]=useState('');
  const alive=useRef(false),seq=useRef(0),writing=useRef(false);
  useEffect(()=>{
    if(!active||!api?.quickState){hold(false);mark('');tell('');set(null);return;}
    alive.current=true;
    let timer;
    async function poll(){
      clearTimeout(timer);
      if(writing.current||document.hidden)return;
      const n=++seq.current;
      const next=await api.quickState('read').catch(()=>null);
      if(!alive.current||n!==seq.current)return;
      set(next||empty);
      timer=setTimeout(poll,next?.hotspotStatus==='busy'?1500:6500);
    }
    poll();
    window.addEventListener('focus',poll);
    document.addEventListener('visibilitychange',poll);
    return ()=>{
      alive.current=false;seq.current++;clearTimeout(timer);
      window.removeEventListener('focus',poll);
      document.removeEventListener('visibilitychange',poll);
    };
  },[active,busy,detail,changing]);
  const toggle=async(confirmed=false)=>{
    if(writing.current)return;
    if(!api?.quickState)return;
    hold(true);writing.current=true;tell('');ask(null);
    seq.current++;
    try{
      const before=state||await api.quickState('read').catch(()=>null);
      if(!alive.current)return;
      if(typeof before?.hotspot!=='boolean'){
        set(before||empty);view('hotspot');return;
      }
      const target=confirmed?false:!before.hotspot;
      const next=await api.quickState('hotspot',confirmed?'confirmed-off':target).catch(()=>null);
      if(!alive.current)return;
      set(next||empty);
      if(next?.hotspotStatus==='confirm'){view('hotspot');ask({hotspot:true});}
      else if(next?.hotspot!==target){
        tell(reason(next?.hotspotStatus));view('hotspot');
      }
    }finally{
      writing.current=false;if(alive.current)hold(false);
    }
  };
  const switchSystem=async(key,settings,notify)=>{
    if(writing.current||!alive.current)return;
    const target=typeof state?.[key]==='boolean'?!state[key]:'toggle';
    writing.current=true;seq.current++;mark(key);
    try{
      const result=await api.quickState(key,target).catch(()=>null);
      if(!alive.current)return;
      if(typeof result?.value==='boolean')set(prev=>({...prev,[key]:result.value}));
      if(result?.status==='ready'&&typeof result.value==='boolean'&&(target==='toggle'||target===result.value))return;
      if(result?.status==='cancelled')return;
      if(result?.status==='pending'||!result){notify('Не удалось подтвердить переключение. Удерживайте значок для настройки.');return}
      settings(key);
    }finally{writing.current=false;if(alive.current)mark('')}
  };
  return {state,busy,error,toggle,switchSystem,changing,clearError:()=>tell('')};
}
export function Hotspot({control,question,ask,back,settings,full=false,children}){
  const {state,busy,toggle,error}=control;
  const known=typeof state?.hotspot==='boolean';
  return <div className="radioPage hotspotPage">
    <header><button aria-label={full?"Назад":"Назад в панель"} onClick={back}><ChevronLeft/></button><strong>Точка доступа</strong></header>
    {known&&<button role="switch" className="radioToggle" aria-label="Мобильная точка доступа"
      aria-checked={state.hotspot} disabled={busy||!!question||!!control.changing} onClick={()=>toggle()}>
      <Radio/>{busy?'Переключение…':state.hotspot?'Включено':'Выключено'}<i/></button>}
    <p role="status">{error||(!state?'Проверка подключения…':!known?reason(state.hotspotStatus):state.hotspot?
      state.clients==null?'Общий доступ включён':'Подключено устройств · '+state.clients:
      'Используйте интернет этого компьютера на других устройствах.')}</p>
    {question?.hotspot?<div className="confirmWifi" role="alertdialog" aria-label="Отключить точку доступа?">
      <strong>Отключить точку доступа?</strong>
      <p>Подключённые устройства потеряют доступ к интернету через этот ПК.</p>
      <div><button onClick={()=>ask(null)}>Отмена</button><button onClick={()=>toggle(true)}>Отключить</button></div>
    </div>:<>{children}<button className="systemRadio" disabled={busy} onClick={()=>settings('hotspot')}><Settings/>{full?"Изменить сеть и пароль в Windows":"Параметры точки доступа"}<ChevronRight/></button></>}
  </div>;
}
