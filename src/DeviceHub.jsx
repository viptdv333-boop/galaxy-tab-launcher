import React,{useState,useEffect,useRef,useLayoutEffect} from 'react';
import {ArrowUpRight,Bluetooth,Cast,Camera,Check,ChevronDown,ChevronLeft,ChevronRight,Fingerprint,Gamepad2,HardDrive,Keyboard,Monitor,Mouse,Plus,Printer,RefreshCw,Speaker,Usb} from 'lucide-react';
import {DeviceIcon} from './PanelTools';
import './device-hub.css';
const api=window.androidShell;
const usbStates={disabled:'Отключено в Windows',problem:'Ошибка устройства',unknown:'Состояние неизвестно',present:'Обнаружено',active:'Активно'};
const printerStates={offline:'Автономная работа',paused:'Печать приостановлена',jam:'Замятие бумаги',paper:'Нет бумаги',toner:'Нет тонера',error:'Ошибка печати',printing:'Идёт печать',busy:'Занят',low:'Мало тонера',installed:'Установлен'};
const usbKinds=[
  ['Keyboard',Keyboard,'Клавиатура','typing'],['Mouse',Mouse,'Мышь','mouse'],['Camera',Camera,'Камера','camera'],
  ['Bluetooth',Bluetooth,'Адаптер Bluetooth','bluetooth'],['Biometric',Fingerprint,'Биометрия','devices'],
  ['DiskDrive',HardDrive,'Накопитель','storage'],['MEDIA',Speaker,'Аудиоустройство','sound'],
  ['Printer',Printer,'Принтер','printers'],['Monitor',Monitor,'Дисплей','displays']
];
function usbInfo(d){
  if(/dualshock|gamepad|xbox controller/i.test(d.name))return [Gamepad2,'Контроллер','devices'];
  const kind=usbKinds.find(([k])=>d.classes?.includes(k));
  return kind?kind.slice(1):[Usb,'USB','usb'];
}
function Row({icon:Icon,graphic,name,sub,active,click,children,arrow,tag}){
  return <div className="deviceRow" data-device={tag}>
    <button className="deviceLine" onClick={click} aria-label={name} aria-expanded={arrow?undefined:active}>
      <i>{graphic||<Icon/>}</i>
      <span><strong dir="auto">{name}</strong>{sub&&<small>{sub}</small>}</span>
      {arrow==='system'?<ArrowUpRight/>:arrow?<ChevronRight/>:<ChevronDown/>}
    </button>
    {active&&<div className="deviceDetail">{children}</div>}
  </div>;
}
function DefaultDialog({row,back,submit}){
  const ref=useRef();
  useLayoutEffect(()=>{const node=ref.current;node.showModal();return ()=>node.close()},[]);
  return <dialog className="printerConfirm" aria-labelledby="printerTitle" ref={ref} onCancel={e=>{e.preventDefault();back()}}>
    <strong id="printerTitle">Выбрать принтер по умолчанию?</strong>
    <p>Windows будет предлагать «{row.name}» для печати в этой учётной записи.</p>
    <div><button onClick={back}>Отмена</button><button onClick={submit}>Выбрать</button></div>
  </dialog>;
}
export function DeviceHub({back,open,question,ask,tell,system,scroll,values,hubPosition}){
  const [data,set]=useState({}),[active,expand]=useState(''),[working,mark]=useState(false);
  const live=useRef(false),locks=useRef(new Set()),rev=useRef(0),pendingPosition=useRef(hubPosition.current);
  const bt=values.bluetooth==null?null:!!values.bluetooth;
  const radio=useRef(bt);radio.current=bt;
  const refresh=async(key)=>{
    if(!live.current||document.hidden||locks.current.has(key))return;
    if(key==='bt'&&radio.current!==true)return;
    const version=rev.current;
    locks.current.add(key);
    const result=await (key==='bt'?api.connections('bluetooth'):key==='screens'?api.displays('read'):api.peripherals(key)).catch(()=>null);
    locks.current.delete(key);
    if(!live.current)return;
    if(key==='bt'&&version!==rev.current){refresh('bt');return}
    if(key==='printers'&&locks.current.has('default'))return;
    const ok=result&&Array.isArray(result.items)&&(key!=='bt'||result.status==='ok');
    set(prev=>({...prev,[key]:ok?result:null}));
  };
  const reload=()=>{for(const key of ['bt','usb','printers','screens'])refresh(key)};
  useEffect(()=>{
    live.current=true;
    const off=api.listen(e=>{if(e?.devicesChanged)reload();else if(e?.displaysChanged)refresh('screens')});
    window.addEventListener('focus',reload);
    document.addEventListener('visibilitychange',reload);
    const timer=setInterval(()=>{
      if(document.hidden||!document.hasFocus())return;
      refresh('bt');if(!locks.current.has('default'))refresh('printers');
    },12000);
    for(const key of ['usb','printers','screens'])refresh(key);
    return ()=>{live.current=false;off?.();clearInterval(timer);window.removeEventListener('focus',reload);document.removeEventListener('visibilitychange',reload)};
  },[]);
  useEffect(()=>{
    rev.current++;set(prev=>({...prev,bt:undefined}));refresh('bt');
  },[bt]);
  useLayoutEffect(()=>{
    if(pendingPosition.current&&data.usb!==undefined&&data.printers!==undefined&&(bt!==true||data.bt!==undefined)){
      scroll.current.scrollTop=pendingPosition.current;pendingPosition.current=0;
    }
  },[data,bt]);
  const go=key=>{hubPosition.current=scroll.current.scrollTop;open(key)};
  const detail=id=>({active:active===id,click:()=>expand(active===id?'':id)});
  useLayoutEffect(()=>{
    if(question?.adding)scroll.current.scrollTop=0;
  },[question?.adding]);
  const printer=data.printers?.items.find(p=>p.id===question?.printer);
  useEffect(()=>{
    if(question?.printer&&!printer){ask(null);tell('Принтер больше недоступен')}
  },[question,printer]);
  const makeDefault=async()=>{
    if(!printer||locks.current.has('default'))return;
    locks.current.add('default');mark(true);ask(null);
    const r=await api.peripherals('default',printer.id).catch(()=>null);
    locks.current.delete('default');
    if(!live.current)return;
    mark(false);
    if(r?.ok&&r.primary===printer.name&&Array.isArray(r.items))set(old=>({...old,printers:r}));
    else {tell('Не удалось подтвердить смену принтера');refresh('printers')}
  };
  const placeholder=(key,empty)=>data[key]===undefined?<p role="status">Проверка устройств…</p>:!data[key]?
    <button className="deviceRetry" onClick={()=>refresh(key)}>Список недоступен · Повторить</button>:
    !data[key].items.length?<p>{empty}</p>:null;
  const screenCount=data.screens?.items.reduce((n,item)=>n+(item.count||1),0);
  const connected=bt?data.bt?.items.filter(item=>item.connected===true):null;
  const devices=data.usb?.items||[];
  const printers=data.printers?.items||[];
  if(question?.adding)return <div className="deviceHub addingDevice">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Добавить устройство</strong></header>
    <section>
      <Row icon={Bluetooth} name="Поиск устройств" sub="Bluetooth и другие устройства поблизости" arrow="system" click={()=>system('pairDevice')}/>
      <Row icon={Cast} name="Беспроводной дисплей" sub="Выбрать экран · Win + K" arrow="system" click={()=>system('secondDisplay')}/>
      <Row icon={Printer} name="Принтер или сканер" arrow="system" click={()=>system('printers')}/>
      <Row icon={Usb} name="Устройство USB" sub="Подключите устройство к разъёму USB. Коснитесь здесь, чтобы обновить список." arrow="local" click={()=>{reload();ask(null)}}/>
    </section>
    <section><Row icon={Plus} name="Параметры устройств Windows" arrow="system" click={()=>system('devices')}/></section>
  </div>;
  return <div className="deviceHub">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
      <strong>Устройства и принтеры</strong><button aria-label="Обновить" disabled={working} onClick={reload}><RefreshCw size={19}/></button></header>
    <section>
      <Row icon={Bluetooth} name="Bluetooth" arrow="local" click={()=>go('bluetooth')} sub={bt===false?'Выключено':bt===null?'Состояние неизвестно':
        connected?'Подключено устройств · '+connected.length:data.bt===null?'Статус недоступен':'Проверка подключения…'}/>
      {connected?.map((item,i)=><Row key={item.token||i} tag="bluetooth" graphic={<DeviceIcon categories={item.categories}/>} name={item.name} sub="Подключено" arrow="local" click={()=>{go('bluetooth');if(item.token)ask({device:item.token,name:item.name,hub:true})}}/>)}
      <Row icon={Monitor} name="Подключённые дисплеи" sub={screenCount?'Активных экранов · '+screenCount:'Разрешение и ориентация'} arrow="local" click={()=>go('displays')}/>
      <Row icon={Cast} name="Второй экран" sub="Приём изображения на этом ПК" arrow="local" click={()=>go('project')}/>
      <Row icon={Plus} name="Добавить устройство" arrow="local" click={()=>ask({adding:true})}/>
    </section>
    <h3>Принтеры</h3>
    <section>{placeholder('printers','Нет установленных принтеров')}
      {printers.map(p=>{
        const current=p.name===data.printers.primary;
        return <Row key={p.id} icon={Printer} name={p.name} tag="printer" {...detail('p'+p.id)}
          sub={<>{current&&<b><Check size={14}/>По умолчанию</b>}{p.state!=='installed'||!current?printerStates[p.state]:''}{p.jobs>0?' · Заданий '+p.jobs:''}</>}>
          {p.driver&&<span>Драйвер<small dir="auto">{p.driver}</small></span>}
          <span>Заданий в очереди<small>{p.jobs}</small></span>
          {!current&&<button className="deviceAction" disabled={working} onClick={()=>ask({printer:p.id})}>Использовать по умолчанию</button>}
          <button className="deviceAction" onClick={()=>system('printers')}>Управление печатью<ArrowUpRight size={17}/></button>
        </Row>;
      })}
      <Row icon={Plus} name="Добавить принтер" arrow="system" click={()=>system('printers')}/>
    </section>
    <h3>Устройства USB</h3>
    <section>{placeholder('usb','Устройства USB не обнаружены')}
      {devices.map(d=>{
        const [Icon,label,key]=usbInfo(d),external=['camera','devices','printers','usb'].includes(key);
        return <Row key={d.id} tag="usb" name={d.name} sub={label+' · '+usbStates[d.state]} icon={Icon} {...detail(d.id)}>
          {d.vendor&&!d.vendor.startsWith('(')&&<span>Производитель<small>{d.vendor}</small></span>}
          {d.description&&d.description!==d.name&&<span>Описание<small>{d.description}</small></span>}
          <button className="deviceAction" onClick={()=>external?system(key):go(key)}>{external?'Параметры Windows':'Настроить'}{external?<ArrowUpRight size={17}/>:<ChevronRight size={17}/>}</button>
        </Row>;
      })}
    </section>
    {printer&&<DefaultDialog row={printer} back={back} submit={makeDefault}/>}
  </div>;
}
