import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ArrowUpRight,RefreshCw} from 'lucide-react';

const api=window.androidShell;
const controls=[
  ['sticky','Залипание клавиш','Нажимайте клавиши сочетания по очереди.'],
  ['toggle','Звук при переключении клавиш','Сигнал при нажатии Caps Lock, Num Lock и Scroll Lock.']
];
const links=[['holdDelay','Задержка касания и удержания'],['actionTime','Время на выполнение действия'],['keyboard','Экранная клавиатура']];
export function AccessOptions({back,open,system}){
  const [data,update]=useState(),[error,warn]=useState(''),[busy,lock]=useState(false);
  const alive=useRef(false),version=useRef(0),writing=useRef(false);
  async function request(field,after){
    if(writing.current)return;
    const n=++version.current;
    const patch=field?{op:'set',field,after,before:data[field]}:{op:'read'};
    if(field){writing.current=true;lock(true)}
    warn('');
    const result=await api.preferences('accessOptions',patch).catch(()=>null);
    if(!alive.current||n!==version.current)return;
    writing.current=false;lock(false);
    if(Number.isInteger(result?.contact))update(result);
    if(result?.status!=='ready'||field&&result[field]!==after){
      warn(result?.status==='stale'?'Параметр изменился в Windows. Проверьте новое значение.':
        field?'Windows не подтвердила изменение. Обновите данные.':'Не удалось прочитать параметры. Обновите данные.');
    }
  }
  useEffect(()=>{
    alive.current=true;
    const read=()=>request();
    read();window.addEventListener('focus',read);
    return ()=>{alive.current=false;version.current++;window.removeEventListener('focus',read)};
  },[]);
  const toggle=(key,name,note,value,change)=><div className="prefLine" key={key}>
    <button role="switch" className="sessionSwitch" aria-label={name} data-access={key}
      disabled={value<0} aria-checked={value>0} onClick={change}>
      <span>{name}<small>{value<0?'Недоступно в Windows':note}</small></span><i/></button></div>;
  return <><header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Специальные возможности
    <button aria-label="Обновить" style={{marginLeft:'auto'}} disabled={busy} onClick={()=>request()}><RefreshCw size={19}/></button></header>
    <fieldset disabled={busy} className="sessionPage accessOptions">
      {error&&<p role="alert">{error}</p>}
      {!data&&!error&&<p>Чтение параметров Windows…</p>}
      {data&&<>
        <h3>Сенсорный экран</h3>
        <section>{toggle('contact','Показывать касания','Отмечать место касания пальцем.',data.contact,()=>request('contact',data.contact?0:1))}
          {data.contact>0&&toggle('enhanced','Усилить индикацию касаний','Сделать круги крупнее и темнее.',+(data.contact===2),()=>request('contact',data.contact===2?1:2))}
        </section>
        <h3>Физическая клавиатура</h3>
        <section>{controls.map(([k,title,note])=>toggle(k,title,note,data[k],()=>request(k,1-data[k])))}</section>
      </>}
      <h3>Быстрый доступ</h3>
      <section><button className="prefRow" data-link="accessEditor" onClick={async()=>{
        warn('');
        if(!await api.preferences('accessEditor').catch(()=>false))warn('Не удалось открыть редактор панели.');
      }}>Кнопки быстрых настроек<ChevronRight size={16}/></button></section>
      <h3>Управление оболочкой</h3>
      <section>{links.map(([key,title])=><div className="prefLine" key={key}><button className="prefRow" data-link={key} onClick={()=>open(key)}>{title}<ChevronRight size={16}/></button></div>)}</section>
      <section><button className="prefRow" data-link="system" onClick={()=>system('accessibility')}>Другие параметры Windows<ArrowUpRight size={17}/></button></section>
    </fieldset></>;
}
