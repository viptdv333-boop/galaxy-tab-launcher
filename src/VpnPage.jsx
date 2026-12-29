import React,{useEffect,useState,useRef} from 'react';
import {ChevronLeft,ChevronRight,Shield,ShieldCheck,RefreshCw,Settings,ArrowUpRight,KeyRound} from 'lucide-react';
import './vpn.css';
const api=window.androidShell;
function poll(fn,ms){
  const update=()=>{if(!document.hidden)fn()};
  const t=setInterval(update,ms);
  window.addEventListener('focus',update);
  document.addEventListener('visibilitychange',update);
  update();
  return ()=>{clearInterval(t);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)};
}
const tunErrors={
  stopped:'v2rayN не запущен',conflict:'Не удалось определить туннель v2rayN',
  missing:'Переключатель TUN в v2rayN недоступен',denied:'Windows не разрешила управление v2rayN',
  cancelled:'Переключение отменено',timeout:'v2rayN не подтвердил переключение TUN',
  changed:'Состояние v2rayN изменилось',busy:'TUN уже переключается'
};
export function TunIndicator(){
  const [connected,set]=useState(false);
  useEffect(()=>api?.onTunIndicator?.(set),[]);
  return connected?<KeyRound size={15} aria-label="Туннель v2rayN включён" data-tun-indicator="on"/>:null;
}
export function useVpnStatus(enabled,notify){
  const [state,set]=useState({}),pending=useRef(false),sequence=useRef(0),reload=useRef();
  useEffect(()=>{
    if(!enabled||!api?.vpn)return;
    let reading=false;
    const read=async()=>{
      if(reading||pending.current)return;
      const n=++sequence.current;reading=true;
      const result=await api.vpn('tun-status').catch(()=>null);
      if(n===sequence.current)set(result||{});
      reading=false;
    };
    reload.current=read;
    set({});
    const stop=poll(read,5500);
    return ()=>{sequence.current++;reload.current=null;stop()};
  },[enabled]);
  const toggle=async()=>{
    if(pending.current||state.busy)return;
    pending.current=true;
    const n=++sequence.current;
    set(s=>({...s,busy:true}));
    let result;
    try{
      const current=typeof state.on==='boolean'?state:await api.vpn('tun-status');
      if(n!==sequence.current)return;
      result=typeof current?.on==='boolean'?await api.vpn('tun-set',!current.on):current;
    }catch{}finally{
      pending.current=false;
      if(n!==sequence.current)reload.current?.();
      else{
        set(result||{});
        if(result?.status!=='ok')notify(tunErrors[result?.status]||'Не удалось переключить TUN v2rayN');
      }
    }
  };
  return {on:state.on??undefined,busy:!!state.busy,status:state.status,toggle,refresh:()=>reload.current?.()};
}
export function VpnPage({back,question,ask,settings,close,full=false}){
  const [data,set]=useState(),[pending,change]=useState(''),[message,tell]=useState('');
  const live=useRef(false),writing=useRef(false),reading=useRef(false),revision=useRef(0);
  async function refresh(){
    if(reading.current||writing.current)return;
    reading.current=true;
    const n=++revision.current;
    const result=await api.vpn('read').catch(()=>null);
    reading.current=false;
    if(n===revision.current&&live.current)set(result||null);
  }
  useEffect(()=>{
    live.current=true;
    const stop=poll(refresh,3600);
    return ()=>{live.current=false;stop()};
  },[]);
  const item=question?.vpn;
  const outdated=item&&!data?.rows?.some(r=>r.token===item.token&&r.connected===item.connected);
  const tun=useVpnStatus(true,tell);
  const busy=!!pending||data?.busy||tun.busy;
  const hasTun=data?.hasV2ray||typeof tun.on==='boolean'||tun.status==='conflict';
  const tunLabel=tun.busy?'Переключение…':tun.on===true?'Включён':tun.on===false?'Выключен':
    tunErrors[tun.status]||(tun.status?'Состояние недоступно':'Проверка…');
  async function switchTun(){
    if(busy||writing.current)return;
    tell('');revision.current++;
    await tun.toggle();
    if(live.current)refresh();
  }
  async function run(command,token){
    if(writing.current)return;
    writing.current=true;revision.current++;
    change(token);tell('');ask(null);
    try{
      const result=await api.vpn(command,token).catch(()=>null);
      if(!live.current)return;
      if(command==='client'){
        if(result)close?.();else tell('Не удалось открыть приложение VPN.');
      }else if(!result||!['ok','cancelled'].includes(result.status)){
        tell(result?.status==='pending'?'Windows ещё меняет подключение.':result?.status==='stale'?'Состояние изменилось. Выберите профиль ещё раз.':'Windows не подтвердила изменение подключения.');
      }
    }finally{
      writing.current=false;
      if(live.current){change('');refresh()}
    }
  }
  const exit=()=>item?ask(null):back();
  const Icon=data?.on?ShieldCheck:Shield;
  return <div className="vpnPage">
    <header><button aria-label="Назад" onClick={exit}><ChevronLeft/></button><strong>VPN</strong>
      {!item&&<><button aria-label="Обновить подключения" disabled={busy} onClick={()=>{tell('');tun.refresh();refresh()}}><RefreshCw size={20}/></button>
      {!full&&<button aria-label="Настройки VPN" onClick={()=>settings('vpn')}><Settings size={21}/></button>}</>}
    </header>
    {item?<div className="vpnAsk" role="alertdialog" aria-label={item.name}>
      <KeyRound size={30}/><strong>{item.name}</strong>
      <p>{outdated?'Состояние изменилось. Вернитесь к списку.':item.connected?'Отключиться от VPN? Сетевые соединения могут прерваться.':
        data?.on?'Уже есть активное подключение. Новый VPN может изменить маршруты трафика.':'Подключиться к VPN через Windows?'}</p>
      <div><button onClick={exit}>Отмена</button><button disabled={busy||!!outdated} onClick={()=>run(item.connected?'disconnect':'connect',item.token)}>
        {item.connected?'Отключить':'Подключить'}</button></div>
    </div>:<>
      {hasTun&&<button className={'vpnTun'+(tun.on?' active':'')} role="switch" aria-label="v2rayN TUN"
        aria-checked={tun.on===true} aria-busy={tun.busy} disabled={busy||typeof tun.on!=='boolean'} onClick={switchTun}>
        <KeyRound size={22}/><span>v2rayN · TUN<small>{tunLabel}</small></span><i aria-hidden="true"/>
      </button>}
      {message&&<p role="status">{message}</p>}
      <div className={'vpnState'+(data?.on?' active':'')}><Icon size={25}/>
        <span>{data===undefined?'Проверка…':data?.on?data.tunnels?.length?'Туннель активен':'VPN подключён':data?.on===false?'Нет активных подключений':'Состояние недоступно'}
          {!!data?.tunnels?.length&&<small>{data.tunnels.join(' · ')}</small>}</span>
      </div>
      {!!data?.clients?.length&&<><h3>Приложения VPN</h3><div className="vpnRows">
        {data.clients.map(c=><button key={c.id} disabled={busy} onClick={()=>run('client',c.id)}>
          <Shield/><span>{c.name}<small>Открыть приложение</small></span><ArrowUpRight/></button>)}
      </div></>}
      <h3>Профили Windows</h3>
      {data?.rows?.length?<div className="vpnRows">
        {data.rows.map(r=><button aria-label={r.name} key={r.token} disabled={busy} onClick={()=>ask({vpn:r})}>
          {r.connected?<ShieldCheck/>:<KeyRound/>}<span>{r.name}<small>{pending===r.token?'Ожидание Windows…':r.connected?'Подключено':'Отключено'}{r.shared?' · Все пользователи':''}</small></span>
          <ChevronRight/></button>)}
      </div>:<p>{data?.rows?'Нет сохранённых профилей':data===undefined?'Поиск…':'Список профилей недоступен'}</p>}
      <div className="vpnRows vpnMore"><button onClick={()=>settings(full?'vpn':'vpnWindows')}><Settings/><span>Настроить VPN в Windows</span><ChevronRight/></button></div>
      {!full&&<button className="doneRadio" onClick={back}>Готово</button>}
    </>}
  </div>;
}
