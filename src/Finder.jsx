import React from 'react';
import {ChevronRight,History,X,ChevronLeft,Trash2,Search,AppWindow,MapPin,FolderOpen} from 'lucide-react';
import './finder.css';
import {normal} from './settingsIndex';

const storage='tablet.finder';
const switches=[
  ['recent','Недавние запросы','Сохранять на этом устройстве после выбора результата'],
  ['suggest','Предлагаемые приложения','Показывать при открытии поиска'],
  ['settings','Настройки','Искать также в настройках устройства']
];
function loadFinder(){
  let data;
  try{data=JSON.parse(localStorage.getItem(storage))}catch{}
  const history=Array.isArray(data?.history)?data.history.filter(row=>row&&typeof row.text==='string'&&row.text.length<=64&&normal(row.text)&&typeof row.key==='string'&&['app','setting'].includes(row.type)).slice(0,10):[];
  const excluded=Array.isArray(data?.excluded)?data.excluded.filter(id=>typeof id==='string'&&id):[];
  return {excluded,homeFiles:data?.homeFiles!==false,windows:data?.windows===true,recent:data?.recent!==false,suggest:data?.suggest!==false,settings:data?.settings!==false,history};
}
export function useFinder(notify){
  const [value,set]=React.useState(loadFinder);
  function update(change){
    const current=loadFinder();
    const next=change(current);
    if(next===current)return;
    try{localStorage.setItem(storage,JSON.stringify(next));set(next)}
    catch{notify('Не удалось сохранить настройки поиска')}
  }
  function record(query,key,type='app'){
    const text=query.trim();
    if(!normal(text)||text.length>64||!key)return;
    update(prev=>prev.recent?{...prev,history:[{text,type,key},...prev.history.filter(r=>normal(r.text)!==normal(text))].slice(0,10)}:prev);
  }
  const remove=row=>update(prev=>({...prev,history:row?prev.history.filter(r=>r.text!==row.text):[]}));
  const toggle=k=>update(prev=>({...prev,[k]:!prev[k]}));
  const excluded=React.useMemo(()=>new Set(value.excluded),[value.excluded]);
  const include=(ids,enabled)=>update(prev=>{
    const next=new Set(prev.excluded);
    for(const key of ids)enabled?next.delete(key):next.add(key);
    return {...prev,excluded:[...next],history:prev.history.filter(r=>r.type!=='app'||!next.has(r.key))};
  });
  return {...value,excluded,include,remove,record,toggle};
}

export function RecentQueries({finder,shown,restore,clear}){
  if(!finder.recent)return null;
  const items=finder.history.filter(row=>row.type==='app'?shown(row.key):finder.settings);
  if(!items.length)return null;
  return <section className="finderHistory" aria-label="Недавние запросы" onMouseDown={e=>e.preventDefault()}>
    <div onWheel={e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX))e.currentTarget.scrollLeft+=e.deltaY}}>
      {items.map(row=><div key={row.text}>
        <button onClick={()=>restore(row.text)}><History size={16}/><span>{row.text}</span></button>
        <button aria-label={'Убрать запрос '+row.text} onClick={()=>finder.remove(row)}><X size={17}/></button>
      </div>)}
    </div>
    <button aria-label="Очистить историю поиска" onClick={clear}><Trash2 size={19}/></button>
  </section>;
}

export function FinderSources({finder,tools,apps,Icon}){
  const [filter,setFilter]=React.useState('');
  const visible=apps.filter(a=>normal(a.name).includes(normal(filter)));
  const enabled=a=>!finder.excluded.has(a.id);
  const count=visible.filter(enabled).length;
  const all=count===visible.length;
  return <section className="hideApps glass finderSources" role="dialog" aria-label="Приложения для поиска">
    <header><button aria-label="Назад" onClick={tools.back}><ChevronLeft/></button><strong>Приложения для поиска</strong></header>
    <label><Search size={19}/><input type="search" placeholder="Найти приложение" aria-label="Найти приложение" value={filter} onChange={e=>setFilter(e.target.value)}/>
      {filter&&<button aria-label="Очистить фильтр" onMouseDown={e=>e.preventDefault()} onClick={()=>setFilter('')}><X size={18}/></button>}</label>
    <div className="sourceList" key={filter} onMouseDown={e=>e.preventDefault()}>
      {!filter&&apps.some(a=>a.id==='files')&&<button role="switch" data-option="homeFiles"
        disabled={finder.excluded.has('files')} aria-checked={finder.homeFiles&&!finder.excluded.has('files')} onClick={()=>finder.toggle('homeFiles')}>
        <FolderOpen size={25}/><span>Ярлыки файлов и папок<small>{finder.excluded.has('files')?'Включите «Мои файлы» в списке приложений':'Искать по названию на главном экране. Запросы для файлов не сохраняются.'}</small></span><i/>
      </button>}
      {!filter&&<button role="switch" aria-checked={finder.windows} data-option="windows" onClick={()=>finder.toggle('windows')}>
        <AppWindow size={25}/><span>Открытые окна<small>Искать также по заголовкам окон выбранных приложений. Запросы для окон не сохраняются.</small></span><i/>
      </button>}
      {visible.length?<button data-source-all role="switch" aria-checked={all} onClick={()=>finder.include(visible.map(a=>a.id),!all)}>
        <span>{filter?'Все найденные':'Все приложения'} <b>{count} из {visible.length}</b></span><i/>
      </button>:<p>Ничего не найдено</p>}
      {visible.map(a=><button key={a.id} data-source={a.id} aria-label={a.name} role="switch" aria-checked={enabled(a)} onClick={()=>finder.include([a.id],!enabled(a))}>
        <Icon app={a}/><span>{a.name}</span><i/>
      </button>)}
    </div>
  </section>;
}

export function useWindowMatches(api,active,query,apps,excluded){
  const [rows,setRows]=React.useState([]);
  const needle=normal(query);
  const enabled=active&&needle.length>=2;
  React.useEffect(()=>{
    if(!enabled){setRows([]);return}
    let cancelled=false;
    api.getWindows().then(items=>{if(!cancelled)setRows(items||[])}).catch(()=>{if(!cancelled)setRows([])});
    return ()=>{cancelled=true};
  },[api,enabled]);
  return React.useMemo(()=>{
    if(!enabled)return [];
    const allowed=new Map(apps.filter(a=>!excluded.has(a.id)).map(a=>[a.id,a]));
    return rows.flatMap(w=>{
      const app=allowed.get(w.appKey);
      const title=normal(w.title||'');
      if(!app||!title.includes(needle)||normal(app.name).includes(needle))return [];
      return [{key:'window:'+w.id,windowItem:w,app,text:w.title,title:app.name}];
    });
  },[enabled,rows,needle,apps,excluded]);
}

export function FinderOptions({finder,tools,apps}){
  const ref=React.useRef(null);
  const clear=tools.menu==='clearFinder'||tools.menu==='clearFinderSettings';
  const back=()=>tools.show(tools.menu==='clearFinderSettings'?'finder':'');
  React.useLayoutEffect(()=>{
    const node=ref.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog className="finderOptions" aria-labelledby="finderHeading" ref={ref} onCancel={e=>{e.preventDefault();back()}}
    onClick={e=>{if(e.target===e.currentTarget)back()}}>
    {clear?<div>
      <h2 id="finderHeading">Удалить все запросы?</h2>
      <footer><button onClick={back}>Отмена</button>
        <button data-erase onClick={()=>{finder.remove();back()}}>Удалить</button></footer>
    </div>:<div>
      <h2 id="finderHeading"><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Настройки поиска</h2>
      <section>{switches.map(([k,label,hint])=><button key={k} data-option={k} role="switch" aria-checked={finder[k]} onClick={()=>finder.toggle(k)}>
        <span>{label}<small>{hint}</small></span><i/>
      </button>)}
      <button data-sources onClick={()=>tools.show('finderSources')}><span>Приложения для поиска<small>Выбрано {apps.filter(a=>!finder.excluded.has(a.id)).length} из {apps.length}</small></span><ChevronRight size={20}/></button>
      </section>
      <button data-clear-finder disabled={!finder.history.length} onClick={()=>tools.show('clearFinderSettings')}>Очистить историю поиска</button>
    </div>}
  </dialog>;
}

// Search only the active layout, never directory contents or the other Home mode.
// Prefer the current page if a shortcut is present on more than one page.
export function fileMatches(query,pages,page,lookup){
  const needle=normal(query);
  if(!needle)return [];
  const found=new Map();
  for(let offset=0;offset<pages.length;offset++){
    const n=(page+offset)%pages.length;
    for(const slot of pages[n]){
      if(!slot)continue;
      for(const id of slot.members||[slot]){
        const app=lookup.get(id);
        if(!app?.homeFile||found.has(id)||!normal(app.name).includes(needle))continue;
        const place=slot.members?(slot.name||'Папка'):'Мои файлы';
        found.set(id,{key:id,filePage:n,app,text:app.name,title:place+' · Страница '+(n+1)});
      }
    }
  }
  return [...found.values()];
}

export function Finder({matches,suggestions,compact,Icon,open,find,activate,locate}){
  // Prevent a focus change from docking/undocking the keyboard between touch and click.
  const retain=e=>e.preventDefault();
  if(!matches.length)return suggestions.length?<div className="finderSuggestions" role="group" aria-label="Предлагаемые приложения">
    {suggestions.map(app=><button key={app.id} aria-label={app.name} onMouseDown={retain} onClick={()=>open(app)}>
      <Icon app={app}/><span>{app.name}</span>
    </button>)}
  </div>:null;
  const heading=matches.some(r=>r.app?.homeFile)?
    (matches.every(r=>r.app?.homeFile)?'Файлы и папки':'Результаты поиска'):
    matches.every(r=>r.windowItem)?'Открытые окна':matches.some(r=>r.windowItem)?'Настройки и открытые окна':'Настройки';
  return <section className={'finderMatches'+(compact?' compact':'')} aria-label={heading}>
    {!compact&&<h2>{heading}</h2>}
    <div onWheel={e=>{if(compact&&Math.abs(e.deltaY)>Math.abs(e.deltaX))e.currentTarget.scrollLeft+=e.deltaY}}>
      {matches.map(({Icon:Glyph,key,text,title,color,windowItem,app,filePage})=>app?.homeFile?
        <div className="finderFile" key={key}>
          <button data-find-file={key} aria-label={text} aria-description={title} onMouseDown={retain} onClick={()=>open(app)}>
            <Icon app={app}/><span>{text}<small>{title}</small></span>
          </button>
          <button data-file-location={key} aria-label={'Показать на главном экране · '+text} onMouseDown={retain}
            onClick={()=>locate(app,filePage)}><MapPin size={21}/></button>
        </div>:windowItem?
        <button key={key} data-window={windowItem.id} aria-label={text} onMouseDown={retain} onClick={()=>activate(windowItem)}>
          <Icon app={app}/><span>{text}<small>{title} · Открытое окно</small></span><ChevronRight size={17}/>
        </button>:<button key={key} data-find={key} aria-label={text} aria-description={title} onMouseDown={retain} onClick={()=>find(key)}>
        <i style={{backgroundColor:color}}><Glyph size={19}/></i>
        <span>{text}<small>{compact?'Настройки · ':''}{title}</small></span>
        <ChevronRight size={17}/>
      </button>)}
    </div>
  </section>;
}
