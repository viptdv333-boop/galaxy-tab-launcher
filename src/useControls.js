import {useEffect,useRef,useState} from 'react';
const api=window.androidShell;
export function useControls(settings,notify){
  const [values,set]=useState({}),[busy,setBusy]=useState({});
  const timers=useRef({}),pending=useRef({}),revision=useRef(0);
  useEffect(()=>{
    let live=true;
    const refresh=async()=>{
      const seq=revision.current, data=await api?.controls('read').catch(()=>null);
      if(live&&seq===revision.current&&!Object.keys(pending.current).length)set(data||{});
    };
    refresh();const t=setInterval(refresh,12000);
    window.addEventListener('focus',refresh);window.addEventListener('radio-state-refresh',refresh);
    return ()=>{live=false;clearInterval(t);window.removeEventListener('focus',refresh);window.removeEventListener('radio-state-refresh',refresh);};
  },[]);
  const change=(key,value,delay=0)=>{
    const id=++revision.current;
    pending.current[key]=id;
    clearTimeout(timers.current[key]);
    if(delay) set(prev=>({...prev,[key]:value}));
    setBusy(v=>({...v,[key]:true}));
    timers.current[key]=setTimeout(async()=>{
      const data=await api?.controls(key,value).catch(()=>null);
      if(pending.current[key]!==id)return;
      delete pending.current[key];
      setBusy(v=>({...v,[key]:false}));
      if(!data||data[key]==null || (['wifi','bluetooth'].includes(key)&&Number(data[key])!==value)){
        notify('Откройте системные параметры для изменения');
        settings(['mute','volume'].includes(key)?'sound':key==='brightness'?'display':key);
      } else set(v=>({...v,[key]:data[key],...(key==='volume'?{mute:data.mute}:{})}));
    },delay);
  };
  return {values,set,busy,change,pending};
}

export function useRadioStatus(values,enabled){
  const [network,ssid]=useState(''),[accessory,setAccessory]=useState('');
  useEffect(()=>{
    if(!enabled||!api?.connections)return;
    let live=true,timer;
    async function update(){
      const result=await Promise.all([
        values.wifi?api.connections('current').catch(()=>null):null,
        values.bluetooth?api.connections('bluetooth').catch(()=>null):null
      ]);
      if(!live)return;
      const [wifi,bt]=result;
      ssid(wifi?.status==='ok'?wifi.name||'':'');
      const devices=bt?.status==='ok'?bt.items?.filter(d=>d.connected===true):[];
      setAccessory(devices?.length>1?'Подключено · '+devices.length:devices?.[0]?.name||'');
      if(values.wifi||values.bluetooth)timer=setTimeout(update,8000);
    }
    ssid('');setAccessory('');update();
    return ()=>{live=false;clearTimeout(timer)};
  },[values.wifi,values.bluetooth,enabled]);
  return {network,ssid,accessory};
}
