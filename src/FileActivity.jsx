import React,{useEffect,useRef,useState} from 'react';
import {Folder,X} from 'lucide-react';
import './file-activity.css';

const api=window.androidShell;
const names={copy:'Копирование',move:'Перемещение',trash:'Перенос в корзину'};
export function useFileActivity(){
  const [state,set]=useState(null);
  useEffect(()=>api?.onFileActivity?.(set),[]);
  return state;
}
export const canStop=s=>!s.stopping&&(s.percent!=null||s.index+1<s.total);
export function stepText(s){
  if(s.stopping)return s.percent==null?'Остановка после текущего объекта':'Остановка…';
  const item=(s.index+1)+' из '+s.total;
  if(s.percent==null)return item;
  return (s.total>1?item+' · ':'')+s.percent+'%';
}
export function FileChip(){
  const state=useFileActivity();
  if(!state)return null;
  return <span className="fileChip" aria-label={names[state.action]+' · '+stepText(state)}>
    <Folder fill="currentColor" size={13}/>
    <span>{state.stopping?'…':state.percent!=null?state.percent+'%':(state.index+1)+'/'+state.total}</span>
  </span>;
}
export function TransferMeter({state}){
  return <progress aria-label={names[state.action]} value={state.percent??undefined} max="100"/>;
}
export function FileActivity({state,close}){
  const locked=useRef(false);
  const [error,setError]=useState('');
  const send=async cmd=>{
    if(locked.current)return;
    locked.current=true;setError('');
    try{
      const ok=await api.fileActivity(state.token,cmd).catch(()=>false);
      if(!ok)setError('Откройте «Мои файлы», чтобы проверить операцию');
      else if(cmd==='open')close();
    }finally{locked.current=false}
  };
  return <section className="fileActivity" aria-label="Мои файлы">
    <button className="fileOpen" onClick={()=>send('open')} aria-label="Вернуться в Мои файлы">
      <span className="fileEmblem"><Folder size={21} fill="currentColor"/></span>
      <span className="fileDetail"><strong>{names[state.action]}</strong><span>{stepText(state)}</span>
        <TransferMeter state={state}/>
      </span>
    </button>
    {canStop(state)&&<button className="fileStop" onClick={()=>send('stop')}
      aria-label={state.percent==null?'Остановить после текущего объекта':'Остановить копирование'}>
      <X size={22}/>
    </button>}
    {error&&<small role="alert">{error}</small>}
  </section>;
}
