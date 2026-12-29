import React,{useEffect,useMemo,useState} from 'react';
import {ChevronLeft,Search,Check,Minus,X} from 'lucide-react';
import {decodeAction} from './actionShortcuts.mjs';
import {decodePair} from './appPairs.mjs';
import './hidden-apps.css';

const storageKey='tablet.hiddenApps';
function load(){
  try{
    const data=JSON.parse(localStorage.getItem(storageKey));
    if(Array.isArray(data))return new Set(data.filter(id=>typeof id==='string'&&id.length));
  }catch{}
  return new Set();
}
export function useHiddenApps(){
  const [hidden,set]=useState(load);
  useEffect(()=>{
    const sync=e=>{if(e.key===storageKey||!e.key)set(load())};
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  const commit=ids=>{
    const next=new Set(ids);
    try{localStorage.setItem(storageKey,JSON.stringify([...next]));}
    catch{return false;}
    set(next);return true;
  };
  return [hidden,commit];
}
// This only projects the launcher layout. Keep the underlying folder, shortcut,
// saved pair and favorite intact so the original order survives unhiding.
export function concealed(hidden,id){
  return hidden.has(id)||hidden.has(decodeAction(id)?.owner)||!!decodePair(id)?.keys.some(k=>hidden.has(k));
}
export function HiddenApps({apps,hidden,save,cancel,Icon}){
  const [draft,change]=useState(()=>new Set(hidden)),[query,search]=useState('');
  const sorted=useMemo(()=>[...apps].sort((a,b)=>a.name.localeCompare(b.name,'ru')),[apps]);
  const visible=sorted.filter(a=>a.name.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));
  const chosen=sorted.filter(a=>draft.has(a.id));
  const toggle=id=>change(prev=>{
    const next=new Set(prev);
    if(!next.delete(id))next.add(id);
    return next;
  });
  return <section className="hideApps glass" role="dialog" aria-label="Скрыть приложения">
    <header><button aria-label="Назад" onClick={cancel}><ChevronLeft/></button>
      <strong>Скрыть приложения</strong></header>
    <label><Search size={19}/><input type="search" placeholder="Поиск" aria-label="Поиск приложений" value={query} onChange={e=>search(e.target.value)}/>
      {query&&<button aria-label="Очистить поиск" onClick={()=>search('')}><X size={18}/></button>}</label>
    {!!chosen.length&&<>
      <h3>Скрытые приложения <span>{chosen.length}</span></h3>
      <div className="hiddenStrip">{chosen.map(a=>
        <button key={a.id} data-show={a.id} aria-label={'Показать '+a.name} onClick={()=>toggle(a.id)}>
          <Icon app={a}/><i><Minus size={15} strokeWidth={3}/></i><span>{a.name}</span>
        </button>)}</div></>}
    <h3>Все приложения</h3>
    <div className="hiddenList" key={query}>{visible.map(a=>
      <button key={a.id} data-hide={a.id} role="checkbox" aria-checked={draft.has(a.id)} onClick={()=>toggle(a.id)}>
        <i>{draft.has(a.id)&&<Check size={16} strokeWidth={3}/>}</i><Icon app={a}/><span>{a.name}</span>
      </button>)}
      {!visible.length&&<p>Ничего не найдено</p>}
    </div>
    <footer><button onClick={cancel}>Отмена</button><button onClick={()=>save([...draft])}>Готово</button></footer>
  </section>;
}
