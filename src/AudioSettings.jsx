import React,{useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Check,ChevronLeft,Headphones,Mic,MicOff,Monitor,RefreshCw,Speaker,Volume2,VolumeX} from 'lucide-react';
import './audio-settings.css';

const read=(...args)=>window.androidShell.audioSettings(...args).catch(()=>null);
function Levels({row,kind,write}){
  const mic=kind==='mic';
  const Sound=mic?(row.mute?MicOff:Mic):(row.mute?VolumeX:Volume2);
  const title=mic?'Уровень микрофона':kind==='app'?'Громкость · '+row.name:'Громкость устройства';
  const muteLabel=(row.mute?'Включить ':'Выключить ')+(mic?'микрофон':'звук')+(kind==='app'?' · '+row.name:'');
  if(row.volume==null)return null;
  return <div className="audioLevels">
    <button aria-label={muteLabel} aria-pressed={!!row.mute} disabled={row.mute==null}
      onClick={()=>write(kind+'-mute',row.token,+!row.mute)}><Sound size={22}/></button>
    <input aria-label={title} aria-valuetext={row.volume+'%'} type="range" value={row.volume} min="0" max="100"
      style={{'--amount':row.volume+'%'}} onChange={e=>write(kind+'-level',row.token,Number(e.target.value))}/>
    <span>{row.volume}%</span>
  </div>;
}
function Devices({items,kind,select,write,disabled}){
  const mic=kind==='mic',title=mic?'Микрофон':'Вывод звука';
  return <><h3>{title}</h3>
    <section aria-label={title}>
      {!items?.length&&<p>{items?'Нет доступных устройств':'Windows не вернула список устройств'}</p>}
      {items?.map(d=>{
        const Icon=mic?Mic:[3,5].includes(d.form)?Headphones:d.form===9?Monitor:Speaker;
        return <div className={'audioDevice'+(d.selected?' chosen':'')} key={d.token}>
          <button role="radio" aria-checked={d.selected} aria-label={d.name} disabled={disabled||d.selected}
            onClick={()=>select(mic?'input':'output',d.token)}>
            <Icon size={21}/><span dir="auto">{d.name}</span>{d.selected?<Check size={20}/>:<i/>}
          </button>
          {d.selected&&<Levels row={d} kind={kind} write={write}/>}
        </div>
      })}
    </section>
  </>;
}
function Mixer({data,write}){
  const device=data.outputs?.find(d=>d.selected);
  return <>
    {device&&<><h3>Устройство вывода</h3><section><div className="mixLine"><strong>{device.name}</strong>
      <Levels row={device} kind="speaker" write={write}/></div></section></>}
    <h3>Приложения</h3>
    <section>
      {!data.apps?.length&&<p>{data.apps?'Приложения появятся здесь, когда начнут воспроизводить звук.':'Микшер недоступен для этого устройства.'}</p>}
      {data.apps?.map(row=><div className="mixLine" key={row.token}>
        <strong dir="auto">{row.name}</strong>
        {row.playing&&<small>Воспроизведение</small>}
        <Levels {...{row,write}} kind="app"/>
      </div>)}
    </section>
  </>;
}

export function AudioSettings({detail,back,tell,system}){
  const [data,set]=useState(),[switching,wait]=useState(false);
  const mixer=detail==='soundMixer',mounted=useRef(false),pending=useRef(new Map()),running=useRef(false);
  const snapshot=useRef(null),refreshTimer=useRef(),lastSet=useRef(0);
  function publish(){
    if(!mounted.current)return;
    if(!snapshot.current){set(null);return}
    const next={...snapshot.current};
    for(const key of ['inputs','outputs','apps']){
      next[key]=next[key]?.map(d=>{
        let row=d;
        for(const cmd of pending.current.values())if(cmd.id===d.token){
          if(cmd.action.endsWith('-level'))row={...row,volume:cmd.value};
          if(cmd.action.endsWith('-mute'))row={...row,mute:!!cmd.value};
        }
        return row;
      });
    }
    set(next);
  }
  async function drain(){
    if(running.current)return;
    running.current=true;
    try{
      while(pending.current.size){
        const [key]=pending.current.keys();
        const delay=lastSet.current+65-performance.now();
        if(delay>0&&key.includes('-level:'))await new Promise(resolve=>setTimeout(resolve,delay));
        const cmd=pending.current.get(key);
        if(cmd.action.endsWith('-level'))lastSet.current=performance.now();
        const result=await read(cmd.action,cmd.id,cmd.value);
        if(pending.current.get(key)===cmd)pending.current.delete(key);
        if(result?.accepted&&['output','speaker-level','speaker-mute'].includes(cmd.action)){
          clearTimeout(refreshTimer.current);
          refreshTimer.current=setTimeout(()=>window.dispatchEvent(new Event('radio-state-refresh')),180);
        }
        if(!mounted.current)continue;
        if(['input','output'].includes(cmd.action))wait(false);
        if(cmd.action!=='read'&&!result?.accepted)tell('Windows не подтвердила изменение. Проверьте устройство.');
        snapshot.current=result;
        publish();
      }
    }finally{
      running.current=false;

    }
  }
  function write(action,id,value){
    if(action==='read'&&running.current)return;
    if(action==='input'||action==='output')wait(true);
    pending.current.set(action+':'+(id||''),{action,id,value});
    publish();drain();
  }
  useEffect(()=>{
    mounted.current=true;
    const sync=()=>{if(!document.hidden)write('read')};
    write('read');
    const timer=setInterval(sync,2400);
    window.addEventListener('focus',sync);
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      mounted.current=false;clearInterval(timer);
      window.removeEventListener('focus',sync);
      document.removeEventListener('visibilitychange',sync);
    };
  },[]);
  return <div className="audioSettings">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{mixer?'Микшер громкости':'Аудиоустройства'}
      <button aria-label="Обновить устройства" onClick={()=>write('read')}><RefreshCw size={19}/></button></header>
    {!data?<p role="status">{data===null?'Не удалось получить параметры звука.':'Загрузка…'}</p>:mixer?
      <Mixer {...{data,write}}/>:<>
        <Devices items={data.outputs} kind="speaker" disabled={switching||!data.canSwitch} select={write} write={write}/>
        <Devices items={data.inputs} kind="mic" disabled={switching||!data.canSwitch} select={write} write={write}/>
        {!data.canSwitch&&<p>Выберите устройство по умолчанию в параметрах Windows.</p>}
      </>}
    <section><button className="prefRow" onClick={()=>system(detail)}>Дополнительные параметры Windows<ArrowUpRight size={17}/></button></section>
  </div>;
}
