import React,{useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,Image,Monitor,RefreshCw} from 'lucide-react';
import './windows-gallery.css';

const request=(action,id)=>window.androidShell.windowsWalls(action,id);
export function useWindowsLibrary(visible){
  const [rows,set]=useState(null),[version,reload]=useState(0);
  const scroll=useRef(0);
  const retry=()=>{set(null);reload(v=>v+1)};
  useEffect(()=>{
    if(!visible||!window.androidShell?.windowsWalls)return;
    let live=true;
    request(version?'refresh':'list').then(items=>{if(live)set(items||[])}).catch(()=>{if(live)set([])});
    return ()=>{live=false};
  },[visible,version]);
  return {rows,retry,scroll};
}
const covers=new Map();
async function thumbnail(id){
  const ready=covers.get(id);
  if(ready)return ready;
  const value=await request('thumb',id);
  if(!value)return null;
  if(covers.size>=64)covers.delete(covers.keys().next().value);
  covers.set(id,value);return value;
}
function Cover({id}){
  const [src,show]=useState(()=>covers.get(id));
  useEffect(()=>{
    let live=true;
    thumbnail(id).then(value=>{if(live)show(value)}).catch(()=>{if(live)show(null)});
    return ()=>{live=false};
  },[id]);
  return src?<img alt="" draggable={false} src={src}/>:<Image size={22}/>;
}
export function WindowsRow({library,selected,open}){
  if(!window.androidShell?.windowsWalls)return null;
  const rows=library.rows;
  const samples=rows?.filter((r,i)=>rows.findIndex(x=>x.group===r.group)===i).slice(0,3);
  return <button className="windowsRow" onClick={open} aria-label="Обои Windows">
    <span className="systemSamples">{samples?.length?samples.map(r=><Cover key={r.id} id={r.id}/>):<Monitor size={24}/>}</span>
    <span>Обои Windows{selected&&<Check size={16}/>}</span>
    {rows?.length>0&&<small>{rows.length}</small>}<ChevronRight size={20}/>
  </button>;
}
export function WindowsGallery({library:{rows,retry,scroll},saved,selected,edit,back,decode}){
  const [busy,setBusy]=useState(''),[error,report]=useState('');
  const body=useRef();
  React.useLayoutEffect(()=>{if(rows)body.current.scrollTop=scroll.current},[rows]);
  const choose=async item=>{
    if(busy)return;
    if(saved?.systemId===item.id){edit(saved);return;}
    setBusy(item.id);report('');
    try{
      const data=await request('read',item.id);
      if(!data?.bytes?.length)throw Error();
      const image=await decode(new Blob([data.bytes],{type:data.type}));
      if(body.current)edit({...image,systemId:item.id});
    }catch{
      if(body.current){setBusy('');report('Не удалось открыть обои. Обновите список или выберите другой фон.')}
    }
  };
  const groups=new Map();
  if(rows&&saved&&!rows.some(x=>x.id===saved.systemId))
    groups.set('Сохранённые',[{id:saved.systemId,copy:saved.url}]);
  for(const item of rows||[]){
    if(!groups.has(item.group))groups.set(item.group,[]);
    groups.get(item.group).push(item);
  }
  return <section className="windowsGallery glass" role="dialog" aria-label="Обои Windows">
    <header><button aria-label="Назад к оформлению" onClick={back}><ChevronLeft/></button>
      <strong>Обои Windows</strong>
      <button aria-label="Обновить список обоев" disabled={!!busy||!rows} onClick={()=>{report('');retry()}}><RefreshCw size={20}/></button>
    </header>
    {error&&<div role="alert">{error}</div>}
    <div className="windowsScroll" ref={body} onScroll={e=>{scroll.current=e.currentTarget.scrollTop}}>
      {!rows?<p role="status">Загрузка обоев…</p>:!rows.length&&<p>В Windows не удалось найти обои.</p>}
      {[...groups].map(([group,items])=><div key={group} className="windowsGroup">
        <h3>{group}</h3>
        <div>{items.map((item,i)=>{
          const title=item.active?'Текущий фон Windows':group+' '+(i+1);
          const on=selected&&saved?.systemId===item.id;
          return <button key={item.id} aria-label={title} aria-pressed={!!on} disabled={!!busy}
            data-wall-id={item.id} onClick={()=>choose(item)}>
            {item.copy?<img src={item.copy} alt=""/>:<Cover id={item.id}/>}
            {item.active&&<small>Фон Windows</small>}{on&&<Check size={22}/>}
            {busy===item.id&&<span role="status">Загрузка…</span>}
          </button>;
        })}</div>
      </div>)}
    </div>
  </section>;
}
