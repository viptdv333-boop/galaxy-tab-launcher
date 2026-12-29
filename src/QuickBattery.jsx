import React,{useEffect,useState} from 'react';
import {BatteryCharging,BatteryFull,BatteryMedium,BatteryLow,PlugZap,ChevronRight} from 'lucide-react';
import {batterySummary} from './battery-status.mjs';
import BatteryIndicator from './BatteryIndicator';
export default function QuickBattery({open,compact=false}){
  const [data,set]=useState(null);
  useEffect(()=>{
    let live=true,pending=false;
    const read=async()=>{
      if(pending)return;pending=true;
      try{const result=await window.androidShell?.energy?.('read');if(live)set(batterySummary(result))}
      catch{if(live)set(null)}finally{pending=false}
    };
    read();const timer=setInterval(read,20000);window.addEventListener('focus',read);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',read)};
  },[]);
  const Icon=!data?BatteryMedium:!data.present?PlugZap:data.charging?BatteryCharging:data.level!=null&&data.level<20?BatteryLow:data.level!=null&&data.level>=90?BatteryFull:BatteryMedium;
  const title=data?.level!=null?data.level+'%':data&&!data.present?'Питание':'Батарея';
  const status=data?.status||'Источник питания неизвестен';
  if(data?.level!=null)return <BatteryIndicator level={data.level} charging={data.charging} open={open}/>;
  return <button type="button" className={'quickBattery'+(compact?' compact':'')} onClick={open} aria-label={title+' · '+status}>
    <Icon/><span><strong>{title}</strong><small>{status}</small></span>{!compact&&<ChevronRight/>}
  </button>;
}
