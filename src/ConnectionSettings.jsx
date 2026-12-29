import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Plane,Settings} from 'lucide-react';
import {Hotspot} from './QuickState';

const bandName={Auto:'Авто',TwoPointFourGigahertz:'2,4 ГГц',FiveGigahertz:'5 ГГц',SixGigahertz:'6 ГГц'};
const api=window.androidShell;

export function ConnectionSettings({detail,quick,question,ask,back,system,tell,flipAirplane,open,values}){
  const {state,busy,changing}=quick;
  if(detail==='airplane'){
    const known=typeof state?.airplane==='boolean';
    return <div className="radioPage linkOptions">
      <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Авиарежим</header>
      {known&&<button className="radioToggle" role="switch" aria-label="Авиарежим" aria-checked={state.airplane}
        disabled={busy||!!changing} onClick={flipAirplane}><Plane/>{changing?'Переключение…':state.airplane?'Включено':'Выключено'}<i/></button>}
      <p role="status">{!state?'Проверка состояния…':!known?'Не удалось определить состояние авиарежима. Проверьте параметры Windows.':
        'В авиарежиме беспроводные подключения могут отключиться. Wi-Fi и Bluetooth можно включить отдельно.'}</p>
      <section>{['wifi','bluetooth'].map(key=><div className="prefLine" key={key}>
        <button className="prefRow" onClick={()=>open(key)}><span>{key==='wifi'?'Wi-Fi':'Bluetooth'}
        {values[key]!=null&&<small>{values[key]?'Включено':'Выключено'}</small>}</span><ChevronRight size={18}/></button></div>)}</section>
      <button className="systemRadio" onClick={()=>system('airplane')} disabled={!!changing}><Settings/>Параметры Windows<ChevronRight/></button>
    </div>;
  }
  return <Hotspot control={quick} {...{question,ask,back}} settings={system} full>
    {typeof state?.hotspot==='boolean'&&<AccessPoint enabled={state.hotspot} busy={busy} tell={tell}/>}
  </Hotspot>;
}

function AccessPoint({enabled,busy,tell}){
  const [info,setInfo]=useState(null),[saving,save]=useState(false);
  const rev=useRef(0),writing=useRef(false);
  useEffect(()=>{
    let live=true;
    const refresh=async()=>{
      if(document.hidden||writing.current)return;
      const n=++rev.current;
      const data=await api.quickState('accesspoint','read').catch(()=>null);
      if(live&&n===rev.current)setInfo(data);
    };
    refresh();window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{live=false;window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
  },[enabled]);
  const toggle=async()=>{
    if(writing.current||busy)return;
    writing.current=true;save(true);++rev.current;
    const target=!info.timeout;
    const result=await api.quickState('accesspoint',target).catch(()=>null);
    if(result)setInfo(result);
    if(result?.timeout!==target)tell('Windows не подтвердила изменение таймера');
    writing.current=false;save(false);
  };
  if(!info)return null;
  const rows=[['Имя сети',info.name],['Диапазон',bandName[info.band]],['Максимум устройств',info.limit]].filter(([,value])=>!!value);
  return <div className="linkOptions">
    {!!rows.length&&<section>{rows.map(([label,value])=><div className="prefLine" key={label}>
      <div className="prefRow">{label}<small dir="auto">{value}</small></div></div>)}</section>}
    {typeof info.timeout==='boolean'&&<section><button className="radioToggle multiPref" role="switch"
      aria-label="Автоотключение" aria-checked={info.timeout} disabled={busy||saving} onClick={toggle}>
      <span>Автоотключение<small>Выключать точку доступа, если к ней никто не подключён</small></span><i/></button></section>}
  </div>;
}
