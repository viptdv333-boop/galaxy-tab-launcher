import React,{useEffect,useMemo,useState} from 'react';
import {AppWindow,Check,ChevronLeft,Plus,Search,X} from 'lucide-react';
import {concealed,useHiddenApps} from './HiddenApps';

export const appTile=k=>typeof k==='string'&&k.startsWith('app:')&&k.length>4;
const keyFor=id=>id==='calc'?'calc':'app:'+id;

export function useQuickApps(order,editing,compact,Icon){
  const [hidden]=useHiddenApps();
  const [catalog,set]=useState(null);
  const need=!compact&&(editing||order.some(appTile));
  useEffect(()=>{
    if(!need)return;
    let live=true,updated=false;
    const off=window.androidShell?.listen(data=>{
      if(Array.isArray(data?.catalog)){updated=true;set(data.catalog)}
    });
    window.androidShell?.getApps().then(items=>{
      if(live&&!updated)set(Array.isArray(items)?items:[]);
    },()=>{if(live&&!updated)set([])});
    return ()=>{live=false;off?.()};
  },[need]);
  const apps=useMemo(()=>catalog?.filter(a=>a.name&&a.id&&!concealed(hidden,a.id))
    .map(a=>({...a,key:keyFor(a.id)})).sort((a,b)=>a.name.localeCompare(b.name,'ru')),[catalog,hidden]);
  const lookup=useMemo(()=>new Map(apps?.map(a=>[a.key,a])),[apps]);
  const buttons=useMemo(()=>order.filter(appTile).map(key=>{
    const app=lookup.get(key);
    return app?[key,app.name,()=> <Icon app={app}/>]:[key,apps?'Недоступно':'Загрузка…',AppWindow];
  }),[order,lookup,Icon,apps]);
  return {apps,lookup,buttons};
}

export function QuickAppList({apps,order,Icon,select,back}){
  const [query,search]=useState('');
  const filter=query.trim().toLocaleLowerCase();
  const matches=apps?.filter(a=>a.name.toLocaleLowerCase().includes(filter));
  return <div className="quickAppList">
    <header><button aria-label="Назад к кнопкам" onClick={back}><ChevronLeft/></button><strong>Добавить приложение</strong></header>
    <div className="quickAppSearch"><Search size={20}/>
      <input type="text" aria-label="Поиск приложений" placeholder="Поиск" value={query} onChange={e=>search(e.target.value)}/>
      {query&&<button aria-label="Очистить поиск" onClick={()=>search('')}><X size={18}/></button>}
    </div>
    {!matches?.length&&<p>{apps?'Нет доступных приложений по этому запросу':'Загрузка…'}</p>}
    {matches?.map(a=>{
      const added=order.includes(a.key);
      return <button key={a.key} disabled={added} aria-label={(added?'Уже добавлено · ':'Выбрать · ')+a.name}
        onClick={()=>select(a)}><Icon app={a}/><span>{a.name}</span>{added?<Check/>:<Plus/>}</button>;
    })}
  </div>;
}
