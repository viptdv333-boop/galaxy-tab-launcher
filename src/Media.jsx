import {VolumeSlider} from './VolumeSlider';
import {suppressRelease} from './usePanelSwipe';
import React,{useEffect,useRef,useState} from 'react';
import {Play,Pause,Repeat,Repeat1,Shuffle,SkipBack,SkipForward,Music2,Headphones,Speaker,Monitor,Volume2,VolumeX,
  RefreshCw,ChevronLeft,ChevronRight,Settings,Check,SlidersHorizontal,Bluetooth} from 'lucide-react';

const api=window.androidShell;
export function useMedia(enabled,onVolume,choice){
  const [state,setState]=useState(null),[selected,setSelected]=useState(()=>choice?.current||''),[error,tell]=useState('');
  const [busy,setBusy]=useState(false),job=useRef(false),epoch=useRef(0),volume=useRef();
  volume.current=onVolume;
  const select=key=>{if(choice)choice.current=key;setSelected(key)};
  async function run(action='read',token,value){
    const id=++epoch.current;
    if(action!=='read'){
      job.current=true;setBusy(true);tell('');
    }
    const result=await api.media(action,token,value).catch(()=>null);
    if(id!==epoch.current)return;
    job.current=false;setBusy(false);
    if(!result||!Array.isArray(result.outputs)&&!Array.isArray(result.sessions)){
      tell('Панель мультимедиа недоступна');setState(null);return;
    }
    const output=result.outputs?.find(o=>o.selected);
    if(output&&output.volume!=null)volume.current(output.volume,output.mute);
    if(choice?.current&&!result.sessions?.some(s=>s.token===choice.current))select('');
    setState({...result,stamp:performance.now()});
    if(!result.accepted&&action!=='read')tell(action==='output'?'Windows не подтвердила смену устройства':'Проигрыватель не принял команду');
    else if(action==='read')tell(previous=>previous==='Панель мультимедиа недоступна'?'':previous);
  }
  useEffect(()=>{
    if(!enabled||!api?.media)return;
    let alive=true,timer,reading=false;
    async function update(){
      clearTimeout(timer);
      if(!alive||document.hidden||reading)return;
      if(!job.current){reading=true;await run();reading=false}
      if(alive&&!document.hidden)timer=setTimeout(update,2600);
    }
    document.addEventListener('visibilitychange',update);
    update();
    return ()=>{
      epoch.current++;job.current=false;setBusy(false);alive=false;clearTimeout(timer);
      document.removeEventListener('visibilitychange',update);
    };
  },[enabled]);
  const players=state?.sessions||[];
  const index=Math.max(0,players.findIndex(s=>s.token===selected));
  const player=players[index],output=state?.outputs?.find(s=>s.selected);
  const command=(action,value)=>{
    if(job.current||!api?.media)return;
    if(action==='read')tell('');
    return run(action,action==='output'?value:player?.token,action==='seek'?Math.round(value):['shuffle','repeat'].includes(action)?value:undefined);
  };
  return {state,players,player,index,output,busy,error,select,command};
}
function PlayButton({media}){
  const {player:p,command,busy}=media;
  const Icon=p.playing?Pause:Play;
  const action=p.playing?'pause':'play';
  return <button className="mediaPlay" disabled={busy||!(p[action]||p.toggle)} aria-label={p.playing?'Пауза':'Воспроизвести'}
    onClick={()=>command(p[action]?action:'toggle')}><Icon fill="currentColor"/></button>;
}
function Album({image}){
  return <span className="album">{image?<img alt="" draggable={false} src={image}/>:<Music2/>}</span>;
}
function usePlayerSwipe({players,player,select}){
  const touch=useRef();
  return {
    onPointerDown(e){
      touch.current=null;
      if(!e.isPrimary||e.button!==0)return;
      touch.current={id:e.pointerId,x:e.clientX,y:e.clientY,token:player?.token};
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerCancel(){touch.current=null},
    onPointerUp(e){
      const start=touch.current;
      if(!start||e.pointerId!==start.id)return;
      touch.current=null;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if(Math.hypot(dx,dy)<11)return;
      suppressRelease();
      if(Math.abs(dx)<Math.max(36,Math.abs(dy)*1.3)||players.length<2)return;
      const at=players.findIndex(s=>s.token===start.token);
      if(at>=0)select(players[(at+(dx>0?-1:1)+players.length)%players.length].token);
    }
  };
}
function TrackButtons({media}){
  const {busy,player:p,command}=media;
  return <>
    <button disabled={busy||!p.previous} aria-label="Предыдущая запись" onClick={()=>command('previous')}><SkipBack fill="currentColor"/></button>
    <PlayButton media={media}/>
    <button disabled={busy||!p.next} aria-label="Следующая запись" onClick={()=>command('next')}><SkipForward fill="currentColor"/></button>
  </>;
}
export function MediaStrip({media,open,style,compact=false}){
  const {player:p,index,players,error}=media;
  const touch=usePlayerSwipe(media);
  const output=<button className="openOutputs" aria-label="Вывод звука" onClick={open}>Вывод звука</button>;
  if(!p)return <div className="mediaStrip" style={style}>
    <button className="compactTitle" onClick={open} aria-label="Мультимедиа"><Album/><span>Мультимедиа</span></button>
    {output}
  </div>;
  return <div className="mediaStrip hasPlayer" style={style}>
    <button className="trackBrief" onClick={open} aria-label="Мультимедиа" {...touch}>
      <Album image={p.image}/>
      <span className="trackCopy" key={p.token}>
        <strong dir="auto">{p.title||'Мультимедиа'}</strong>
        <small dir="auto">{p.artist||(p.playing?'Воспроизведение':'На паузе')}</small>
      </span>
      {players.length>1&&<span className="playerCounter" aria-label={'Проигрыватель '+(index+1)+' из '+players.length}>{index+1}/{players.length}</span>}
    </button>
    {!compact&&output}
    {!compact&&p.duration>0&&<Timeline media={media} key={p.token+p.title} brief/>}
    <div className="stripControls"><TrackButtons media={media}/></div>
    {error&&<small role="status">{error}</small>}
  </div>;
}
function time(value){
  const t=Math.floor(value/1000);
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function Timeline({media,brief=false}){
  const {player:p,busy,command,state}=media;
  const [now,set]=useState(()=>performance.now()),[scrub,drag]=useState(null);
  const gesture=useRef(null);
  function start(e){
    if(!p.seek||busy||!e.isPrimary||e.button!==0){cancel();return}
    e.preventDefault();
    const node=e.currentTarget;
    node.focus({preventScroll:true});
    node.setPointerCapture(e.pointerId);
    const rect=node.getBoundingClientRect();
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left+7.5,width:Math.max(1,rect.width-15)};
  }
  function cancel(){gesture.current=null;drag(null)}
  function point(e){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.sliding){
      if(Math.abs(dy)>=7&&Math.abs(dy)>=Math.abs(dx)){cancel();return}
      if(Math.abs(dx)<7&&e.type!=='pointerup')return;
      g.sliding=true;
    }
    const ms=Math.min(Math.floor(p.max),Math.max(Math.ceil(p.min),Math.round(p.duration*(e.clientX-g.left)/g.width)));
    if(e.type==='pointerup'){
      cancel();
      if(p.seek&&!busy)command('seek',ms);
    }else drag(ms);
  }
  useEffect(()=>{
    set(performance.now());
    if(!p.playing)return;
    const id=setInterval(()=>set(performance.now()),400);
    return ()=>clearInterval(id);
  },[p.playing,state.stamp]);
  const position=Math.max(0,Math.min(p.duration,p.position+(p.playing?Math.max(0,now-state.stamp)*p.rate:0)));
  const value=scrub??position;
  return <div className="playhead">
    <input type="range" min={0} max={p.duration} step={1} value={value} disabled={!p.seek||busy}
      aria-label="Позиция воспроизведения" aria-valuetext={time(value)}
      style={{'--progress':100*value/p.duration+'%'}}
      onMouseDown={e=>e.preventDefault()} onPointerDown={start} onPointerMove={point} onPointerUp={point}
      onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
      onChange={e=>{if(!gesture.current)drag(Math.min(Math.floor(p.max),Math.max(Math.ceil(p.min),e.target.valueAsNumber)))}}
      onKeyUp={()=>{if(scrub!=null&&!gesture.current)command('seek',scrub);cancel()}}/>
    {(!brief||scrub!=null)&&<><span>{time(value)}</span><span>{time(p.duration)}</span></>}
  </div>;
}
function Transport({media}){
  const {player:p,players,index,select,busy,command}=media;
  const touch=usePlayerSwipe(media);
  const Loop=p.repeatMode===2?Repeat1:Repeat;
  const modes=['Повтор выключен','Повтор списка','Повтор одной записи'];
  return <div className="mediaPlayer">
    <div className="trackInfo" {...touch}>
      <Album image={p.image}/><div><strong dir="auto">{p.title||'Мультимедиа'}</strong><small dir="auto">{p.artist||(p.playing?'Воспроизведение':'На паузе')}</small></div>
    </div>
    {p.duration>0&&<Timeline media={media} key={p.token+p.title}/>}
    <div className="transport">
      {p.shuffle&&<button className="playMode" disabled={busy} aria-label="Перемешать" aria-pressed={p.shuffled}
        onClick={()=>command('shuffle',p.shuffled?0:1)}><Shuffle/></button>}
      <TrackButtons media={media}/>
      {p.repeat&&<button className="playMode" disabled={busy} aria-label={modes[p.repeatMode]} aria-pressed={p.repeatMode!==0}
        onClick={()=>command('repeat',(p.repeatMode+1)%3)}><Loop/></button>}
    </div>
    {players.length>1&&<nav aria-label="Проигрыватели">{players.map((s,n)=>
      <button key={s.token} aria-current={index===n} aria-label={'Проигрыватель '+(n+1)} onClick={()=>select(s.token)}><i/></button>)}</nav>}
  </div>;
}
export function MediaPage({media,values,busy,change,back,settings,bluetooth}){
  const {player,state,command,error}=media;
  return <div className="mediaPage">
    <header><button aria-label="Назад в панель" onClick={back}><ChevronLeft/></button><strong>Вывод звука</strong>
      <div className="grow"/><button aria-label="Обновить устройства" disabled={media.busy} onClick={()=>command('read')}><RefreshCw/></button>
      <button aria-label="Параметры звука" onClick={()=>settings('sound')}><Settings/></button></header>
    {player?<Transport media={media}/>:<div className="mediaIdle"><Album/>{!state?(error||'Загрузка…'):state.sessions?'Нет воспроизведения':'Проигрыватель недоступен'}</div>}
    {error&&state&&<p role="status">{error}</p>}
    <h3>Устройство вывода</h3>
    <div className="outputs" role="radiogroup" aria-label="Устройство вывода">
    {state?.outputs?.map(d=>{
      const Icon=[3,5].includes(d.form)?Headphones:d.form===9?Monitor:Speaker;
      return <div key={d.token} className={d.selected?'selected':''}>
        <button role="radio" aria-checked={d.selected} disabled={media.busy||busy.volume||busy.mute}
          onClick={()=>{if(!d.selected)state.canSwitch?command('output',d.token):settings('sound')}}>
          <Icon/><span dir="auto">{d.name}</span>{d.selected?<Check/>:state.canSwitch?<i/>:<ChevronRight/>}
        </button>
        {d.selected&&d.volume!=null&&values.volume!=null&&<div className="slider">
          <button disabled={busy.mute||media.busy} aria-label={values.mute?'Включить звук':'Выключить звук'} onClick={()=>change('mute',+!values.mute)}>{values.mute?<VolumeX/>:<Volume2/>}</button>
          <VolumeSlider label="Громкость устройства" value={values.volume} disabled={media.busy} change={change}/>
        </div>}
      </div>;
    })}
    </div>
    {state&&!state.outputs?.length&&<p>{state.outputs?'Нет доступных устройств':'Список устройств недоступен'}</p>}
    <button className="systemRadio" onClick={bluetooth}><Bluetooth/>Устройства Bluetooth</button>
    <button className="systemRadio" onClick={()=>settings('soundMixer')}><SlidersHorizontal/>Микшер громкости</button>
    <button className="doneRadio" onClick={back}>Готово</button>
  </div>;
}
