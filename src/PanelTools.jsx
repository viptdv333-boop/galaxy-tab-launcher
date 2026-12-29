import {holdDelay,touchContext} from './touchTiming.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {Wifi,Bluetooth,Check,ChevronLeft,ChevronRight,Plus,Minus,RefreshCw,Mouse,Keyboard,Headphones,Speaker,Gamepad2,Smartphone,Monitor,Printer,Watch} from 'lucide-react';
import {rowsKey,readRows} from './QuickGrid';
import {useQuickDrag,FloatingQuick} from './QuickDrag';
import {PanelLayout,blocks} from './PanelLayout';
import {CompactEditor,CompactLink} from './CompactPanel';
import {QuickAppList,appTile} from './QuickApps';
import WifiNetworks from './WifiNetworks';
import {suppressRelease} from './usePanelSwipe';
const api=window.androidShell;

export function HoldButton({hold,click,children,touchRelease=false,...props}){
  const point=useRef(null),timer=useRef(),ignore=useRef(false);
  const stop=()=>{point.current=null;clearTimeout(timer.current)};
  useEffect(()=>stop,[]);
  return <button {...props} onPointerDown={e=>{
    if(e.isPrimary===false||e.button!==0)return;
    stop();ignore.current=false;
    point.current={x:e.clientX,y:e.clientY};
    timer.current=setTimeout(()=>{ignore.current=true;stop();suppressRelease();hold()},holdDelay());
  }} onPointerMove={e=>{
    const p=point.current;
    if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>10){stop();ignore.current=true;}
  }} onPointerUp={e=>{
    const p=point.current;stop();
    if(touchRelease&&p&&!ignore.current&&e.isPrimary&&e.pointerType==='touch'){
      ignore.current=true;suppressRelease();
      if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<=10)click();
    }
  }} onPointerLeave={stop} onPointerCancel={stop}
    onContextMenu={e=>{e.preventDefault();if(touchContext(e))return;stop();if(!ignore.current){ignore.current=true;suppressRelease();hold()}}}
    onClick={e=>{if(!ignore.current||!e.detail)click();ignore.current=false;}}>{children}</button>;
}

export function DeviceIcon({categories}){
  const types={'Input.Mouse':Mouse,'Input.Keyboard':Keyboard,'Input.Gaming':Gamepad2,
    'Audio.Speaker':Speaker,'Audio.Headphone':Headphones,'Communication.Headset':Headphones,
    'Communication.Phone':Smartphone,'Communication.Smartphone':Smartphone,'Display.Monitor':Monitor,
    'PrintFax.Printer':Printer,'Wearable.Watch':Watch,'Audio':Speaker};
  for(const category of categories||[]){
    const match=Object.keys(types).find(k=>category===k||category.startsWith(k+'.'));
    if(match){const Glyph=types[match];return <Glyph aria-hidden="true"/>}
  }
  return <Bluetooth aria-hidden="true"/>;
}

const btStatus=d=>d.connected===true?'Подключено':d.unconfirmed?'Статус подключения неизвестен':'Сопряжено';
function BluetoothDetails({item,ask,question,settings,unpair,pending}){
  const [available,allow]=useState(null);
  const token=item?.token,name=item?.name;
  useEffect(()=>{
    let alive=true;
    allow(null);
    if(token)api.connections('bluetooth-info',token).then(result=>{
      if(alive)allow(result?.status==='ok');
    }).catch(()=>{if(alive)allow(false)});
    return ()=>{alive=false};
  },[token,name]);
  if(!item)return <p role="status">Устройства больше нет в списке сопряжённых.</p>;
  const type=item.categories?.[0]||'';
  const link=type.startsWith('Input.Mouse')?['mouse','Параметры мыши']:
    type.startsWith('Input.Keyboard')?['typing','Ввод текста']:
    /^(Audio|Communication.Headset)/.test(type)?['sound','Звук']:null;
  return <section className="btDetails">
    <div className="btIdentity">
      <span><DeviceIcon categories={item.categories}/></span>
      <strong dir="auto">{item.name}</strong>
      <small>{item.lowEnergy?'Bluetooth LE':'Bluetooth'}</small>
      <div role="status" data-live={!!item.connected}>{btStatus(item)}</div>
    </div>
    {question.confirm?<div className="confirmWifi" role="group" aria-label="Подтверждение">
      <strong>Отменить сопряжение с «{item.name}»?</strong>
      <p>{type.startsWith('Input.')?'Устройство ввода перестанет работать. ':''}Для повторного использования понадобится новое сопряжение.</p>
      <div><button disabled={pending} onClick={()=>ask({...question,confirm:false})}>Отмена</button>
        <button disabled={available!==true||pending} data-unpair="confirm" onClick={()=>unpair(token)}>Отменить сопряжение</button></div>
    </div>:<>
      <div className="radioRows">
        {link&&<button onClick={()=>settings(link[0])}><span>{link[1]}</span><ChevronRight/></button>}
        <button onClick={()=>settings('bluetooth')}><span>Параметры Bluetooth в Windows</span><ChevronRight/></button>
      </div>
      {available===true&&<button className="systemRadio" data-unpair="ask" onClick={()=>ask({...question,confirm:true})}>Отменить сопряжение</button>}
      {available===false&&<p>Управление сопряжением доступно в параметрах Windows.</p>}
    </>}
  </section>;
}

export function RadioPage({kind,values,busy,change,settings,details,back,onConnected,question,ask}){
  const wifi=kind==='wifi',title=wifi?'Wi-Fi':'Bluetooth',Icon=wifi?Wifi:Bluetooth,on=values[kind];
  const [data,set]=useState(null),[revision,refresh]=useState(0);
  const [pending,wait]=useState(false),[message,tell]=useState('');
  const page=useRef(null),force=useRef(false),reading=useRef(0),lastY=useRef(0);
  const choose=next=>{
    const host=page.current?.closest('.quickSub');
    if(host&&next)lastY.current=host.scrollTop;
    ask(next);tell('');
  };
  React.useLayoutEffect(()=>{
    const host=page.current?.closest('.quickSub');
    if(host)host.scrollTop=question?0:lastY.current;
  },[question]);
  const reload=(scan=false)=>{force.current=scan;lastY.current=0;refresh(n=>n+1)};
  useEffect(()=>{
    let live=true,timer;
    set(null);
    const seq=++reading.current;
    async function read(){
      const action=wifi&&force.current?'scan':kind;
      force.current=false;
      const result=await api.connections(action).catch(()=>null);
      if(!live||seq!==reading.current)return;
      set(result?.status==='ok'&&Array.isArray(result.items)?result:{status:'error'});
      if(!wifi)timer=setTimeout(read,4000);
    }
    if(on)read();
    else if(on!=null)ask(null);
    return ()=>{live=false;clearTimeout(timer)};
  },[kind,on,revision]);
  async function connect(payload){
    if(!question||pending)return;
    const name=payload?.name||question.name;
    wait(true);ask(null);lastY.current=0;tell('Подключение к «'+name+'»…');
    const result=await (payload?api.connections('join',payload):api.connections('connect',question.token)).catch(()=>null);
    wait(false);
    if(result?.status==='ok'){
      tell(payload?.save&&!result.saved?'Подключено. Windows не сохранила профиль.':'Подключено');onConnected(name);
    }else if(result?.status==='exists')tell('Сеть уже сохранена. Выберите её в списке.');
    else if(result?.status==='active')tell('Сеть уже подключена.');
    else tell('Windows не подтвердила подключение. Проверьте доступность сети и её параметры.');
    reload();
  }
  async function unpair(token){
    if(!question?.confirm||pending||token!==question.device)return;
    wait(true);tell('Отмена сопряжения…');
    const result=await api.connections('unpair',token).catch(()=>null);
    wait(false);ask(null);
    tell(result?.status==='ok'?'Сопряжение отменено':result?.status==='stale'?'Список устройств изменился':'Windows не подтвердила отмену сопряжения');
    reload();
  }
  const selected=!wifi&&question?.device&&data?.items?.find(d=>d.token===question.device&&d.name===question.name);
  const connected=data?.items?.filter(d=>d.connected===true)||[];
  const paired=data?.items?.filter(d=>d.connected!==true)||[];
  const rows=items=><div className="radioRows">{items.map((item,i)=>
    <button key={item.token||i} disabled={pending} onClick={()=>item.token?choose({device:item.token,name:item.name}):settings(kind)}>
      <DeviceIcon categories={item.categories}/><span><strong dir="auto">{item.name}</strong><small>{btStatus(item)}</small></span>
      {item.connected===true?<Check/>:<ChevronRight/>}
    </button>)}</div>;
  return <div ref={page} className="radioPage">
    <header><button aria-label={question?"Назад":"Назад в панель"} onClick={()=>question?ask(null):back()}><ChevronLeft/></button><strong>{question?.device?'Устройство':question?.connected?'Сведения о сети':title}</strong>
      <div className="grow"/><button disabled={pending||!on||!!question||!data} aria-label="Обновить список" onClick={()=>{reload(wifi&&data?.access==='allowed');tell('')}}><RefreshCw/></button></header>
    {!question&&<button className="radioToggle" role="switch" aria-checked={!!on} disabled={busy[kind]||pending} onClick={()=>{
      ask(null);tell('');if(on==null)settings(kind);else change(kind,+!on);
    }}><Icon/>{on==null?'Параметры':on?'Включено':'Выключено'}<i/></button>}
    {message&&<p role="status">{message}</p>}
    {on&&<>
      {!data?<p role="status">{wifi?'Поиск сетей…':'Загрузка…'}</p>:data.status!=='ok'?<p>Список недоступен. Откройте параметры Windows.</p>:
        wifi?<WifiNetworks {...{data,question,connect,pending,settings}} scan={()=>reload(true)} ask={choose}/>:question?.device?<BluetoothDetails {...{ask,question,settings,unpair,pending}} item={selected}/>:<>
          <h3 role="status">{connected.length?'Подключённые устройства · '+connected.length:paired.some(d=>d.unconfirmed)?'Подключения не подтверждены':'Нет подключённых устройств'}</h3>
          {!!connected.length&&rows(connected)}
          {!!paired.length&&<><h3>Сопряжённые устройства</h3>{rows(paired)}</>}
        </>}
    </>}
    {!question&&<button className="systemRadio" onClick={()=>settings(wifi?kind:'pairDevice')}><Plus/>{wifi?'Другие сети и параметры Wi-Fi':'Добавить устройство Bluetooth'}</button>}
    {!question&&details?<div className="radioActions">
      <button className="doneRadio" disabled={pending} onClick={details}>Подробнее</button>
      <button className="doneRadio" onClick={back}>Готово</button>
    </div>:(!question||question.connected||question.device&&!question.confirm)&&<button className="doneRadio" onClick={()=>question?ask(null):back()}>Готово</button>}
  </div>;
}

export const joined=()=>localStorage.getItem('tablet.panelMode')==='together';
export function panelSections(){
  let ids;
  try{ids=JSON.parse(localStorage.getItem('tablet.panelBlocks'))}catch{}
  if(Array.isArray(ids)&&!ids.includes('media')&&ids.includes('links'))ids.splice(ids.indexOf('links'),0,'media');
  return [...new Set([...(Array.isArray(ids)?ids.filter(k=>Object.hasOwn(blocks,k)):[]),...Object.keys(blocks)])];
}
export function PanelEditor({backRef,tools,order,save,finish,defaults,sections,arrange,apps,Icon,values,theme,direct}){
  const [page,go]=useState(direct?'buttons':'layout');
  const [draft,sort]=useState(sections);
  const [rows,sizeGrid]=useState(readRows);
  const [miniDraft,updateMini]=useState(null);
  const [together,join]=useState(joined);
  const [failure,warn]=useState(false);
  const original=useRef(order);
  const [listing,list]=useState(false),[pending,replace]=useState('');
  const choice=tools.find(t=>t[0]===pending);
  const target=apps?.find(a=>a.key===pending)||(choice&&{key:pending,name:choice[1],Glyph:choice[2]});
  const root=useRef();
  const [first,pick]=useState('');
  const {drag,bind}=useQuickDrag(order,16,next=>{pick('');save(next)},page==='buttons'&&!target&&!listing);
  const cancelPicker=()=>{list(false);replace('')};
  const apply=()=>{
    try{
      if(miniDraft)localStorage.setItem('tablet.compactPanel',JSON.stringify(miniDraft));
      localStorage.setItem('tablet.tools.compact',JSON.stringify(order));
      localStorage.setItem('tablet.panelMode',together?'together':'separate');
      localStorage.setItem(rowsKey,String(rows));
      arrange(draft);
    }catch{warn(true);return}
    finish();
  };
  const back=()=>{
    if(listing||target){cancelPicker();return}
    if(page==='mini'){go('settings');return}
    if(page!=='layout'&&!direct){pick('');go('layout');return}
    save(original.current);finish();
  };
  React.useLayoutEffect(()=>{
    backRef.current=back;
    return ()=>{backRef.current=null};
  });
  React.useLayoutEffect(()=>{if(root.current)root.current.parentElement.scrollTop=0},[listing,pending,page]);
  const choose=key=>{
    if(target){
      save(order.map(k=>k===key?target.key:k));
      replace('');pick('');return;
    }
    if(first&&first!==key)save(order.map(k=>k===first?key:k===key?first:k));
    pick(first?'':key);
  };
  if(page==='mini')return <div ref={root}><CompactEditor tools={tools} draft={miniDraft} accept={updateMini} back={back}/></div>;
  if(page==='layout')return <div className="panelEditor" ref={root}>
    {failure&&<p role="alert">Не удалось сохранить изменения</p>}
    <PanelLayout sections={draft} arrange={sort} {...{tools,order,values,theme,rows,sizeGrid}}
      configure={()=>go('settings')} buttons={()=>go('buttons')} finish={apply} back={back} reset={()=>{sort(Object.keys(blocks));sizeGrid(4)}}/>
  </div>;
  if(page==='settings')return <div className="panelEditor" ref={root}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Настройки панели</strong></header>
    <div className="panelDiagram" data-together={together} aria-hidden="true">
      <div className="mockShade">
        {together&&<div className="panelDots">{Array.from({length:6},(_,i)=><i key={i}/>)}</div>}
        {[0,1,2].map(i=><div key={i}><i/><span/></div>)}
      </div>
      {!together&&<div className="mockShade">
        <div className="mockRadios"><Wifi/><Bluetooth/></div>
        <div className="panelDots">{Array.from({length:8},(_,i)=><i key={i}/>)}</div>
        <div className="mockMeter"/><div className="mockMeter"/>
      </div>}
    </div>
    <h3>Уведомления и быстрые настройки</h3>
    <div className="themePicker pairMode">
      <button aria-pressed={!together} onClick={()=>join(false)}>Раздельно</button>
      <button aria-pressed={together} onClick={()=>join(true)}>Вместе</button>
    </div>
    <p>{together?'Потяните вниз ещё раз, чтобы раскрыть всю панель.':'Слева — уведомления, справа — быстрые настройки.'}</p>
    {together&&<CompactLink tools={tools} draft={miniDraft} edit={()=>go('mini')}/>}
    <button className="doneRadio" onClick={apply}>Готово</button>
    {failure&&<p role="alert">Не удалось сохранить изменения</p>}
  </div>;
  if(listing)return <div ref={root}><QuickAppList {...{apps,order,Icon}} back={cancelPicker} select={app=>{
    list(false);
    if(order.length===16)replace(app.key);
    else save([...order,app.key]);
  }}/></div>;
  return <div className="panelEditor" ref={root}>
    {target?<header><strong>Выберите кнопку для замены</strong><div className="grow"/>
      <button onClick={cancelPicker}>Отмена</button></header>:<>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Кнопки</strong><div className="grow"/>
      <button className="finishEdit" onClick={direct?apply:back}>Готово</button></header>
    {failure&&<p role="alert">Не удалось сохранить изменения</p>}
    <button className="addQuickApp" onClick={()=>{pick('');list(true)}}><Plus/>Добавить приложение</button>
    <h3>Кнопки · {order.length}/16</h3>
    <p>Удерживайте кнопку и перетащите её. Чтобы поменять две кнопки местами, коснитесь их по очереди.</p></>}
    {target&&<div className="replaceQuickApp">{target.Glyph?<target.Glyph/>:<Icon app={target}/>}<strong>{target.name}</strong></div>}
    <div className="switches" data-quick-grid="" data-replacing={!!target}>{order.map(key=>{
      const [,label,Glyph]=tools.find(([id])=>id===key);
      return <div key={key} data-slot={key} data-quick-slot={key} data-source={drag?.key===key} className={first===key||drag?.to===key?'toolSlot marked':'toolSlot'}>
        <button title={label} aria-label={target?'Заменить · '+label:label} data-tool={key} aria-pressed={first===key}
          {...(target?{onClick:()=>choose(key)}:bind(key,()=>choose(key)))}>
          <Glyph/><span>{key==='location'?'Геоданные':label}</span>
        </button>
        {!target&&<button className="minusTool" aria-label={'Убрать '+label} disabled={order.length===1} onClick={()=>{pick('');save(order.filter(k=>k!==key))}}><Minus/></button>}
      </div>;
    })}</div>
    <FloatingQuick drag={drag} tools={tools}/>
    {!target&&<><div data-return-tools="" data-drop={drag?.to==='remove'}>
    <h3>{drag?.installed&&order.length>1?'Убрать с панели':'Доступные кнопки'}</h3>
    {order.length===16&&<p>Коснитесь нужной кнопки и выберите, какую заменить.</p>}
    <div className="availableTools">{tools.filter(([key])=>!appTile(key)&&!order.includes(key)).map(([key,label,Glyph])=>
      <button key={key} data-add-tool={key} aria-label={'Добавить '+label}
        {...bind(key,()=>{
          if(first)save(order.map(k=>k===first?key:k));
          else if(order.length===16)replace(key);
          else save([...order,key]);
          pick('');
        })}><Glyph/>{label}<Plus/></button>)}</div></div>
    <button className="resetTools" onClick={()=>{save(defaults);pick('')}}>Сбросить порядок кнопок</button></>}
  </div>;
}
