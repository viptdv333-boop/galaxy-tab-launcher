import React,{useEffect,useRef,useState} from 'react';
import {CircleDot,Pause,Play,Square} from 'lucide-react';
import './recording-notice.css';

const api=window.androidShell;
export function useRecording(){
  const [live,set]=useState(null);
  useEffect(()=>api?.onRecording?.(set),[]);
  return live;
}
function Elapsed({live}){
  // The preload and the page share a performance time origin. Wake only
  // for the next displayed second, never when paused or off screen.
  const read=()=>live.elapsed+(live.paused?0:Math.max(0,performance.now()-live.since));
  const [seconds,set]=useState(()=>Math.floor(read()/1000));
  useEffect(()=>{
    let timer;
    function sync(){
      clearTimeout(timer);
      const ms=read();
      set(Math.floor(ms/1000));
      if(!live.paused&&!document.hidden)timer=setTimeout(sync,1008-ms%1000);
    }
    sync();
    document.addEventListener('visibilitychange',sync);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',sync)};
  },[live]);
  const two=n=>String(n).padStart(2,'0');
  return <time>{two(Math.floor(seconds/60))}:{two(seconds%60)}</time>;
}
export function RecordingChip(){
  const live=useRecording();
  if(!live)return null;
  const Glyph=live.paused?Pause:CircleDot;
  return <span className="recordChip" data-paused={live.paused} aria-label={live.paused?'Запись на паузе':'Идёт запись экрана'}>
    <Glyph size={13} strokeWidth={2.7}/><Elapsed live={live}/>
  </span>;
}
export function RecordingNotice({live}){
  const [waiting,setWaiting]=useState(false),[error,report]=useState(false);
  const lock=useRef(false);
  useEffect(()=>()=>{clearTimeout(lock.current);lock.current=null},[]);
  const send=async action=>{
    if(lock.current)return;
    setWaiting(true);report(false);
    const failed=()=>{
      clearTimeout(lock.current);lock.current=null;
      report(true);setWaiting(false);
    };
    lock.current=setTimeout(failed,2000);
    if(!await api.recordControl(live.token,action).catch(()=>false)&&lock.current)failed();
  };
  const Glyph=live.paused?Play:Pause;
  return <section className="recordNotice" data-paused={live.paused} role="group" aria-label="Запись экрана">
    <span className="recordGlyph"><CircleDot size={22} strokeWidth={2.6}/></span>
    <div><strong>Запись экрана</strong><span>{live.paused?'Пауза · ':''}<Elapsed live={live}/></span></div>
    <button disabled={waiting} aria-label={live.paused?'Продолжить запись':'Приостановить запись'}
      onClick={()=>send(live.paused?'resume':'pause')}><Glyph size={20} fill="currentColor"/></button>
    <button disabled={waiting} aria-label="Остановить и сохранить запись" onClick={()=>send('stop')}><Square size={18} fill="currentColor"/></button>
    {error&&<small role="alert">Проверьте состояние записи на плавающей панели</small>}
  </section>;
}
