import {suppressRelease} from './usePanelSwipe';
import {FolderPages} from './FolderPages';
import {checkIconContrast} from './iconContrast';
import React,{useState} from 'react';
import {normal} from './settingsIndex';
import {Plus,X,Search,Minus,Ellipsis,Check,ChevronLeft,FolderPlus,CircleMinus,Home,Mail,Printer,AppWindow,Settings,ShieldCheck} from 'lucide-react';


import {badgeCount} from './badgeKeys.mjs';
export const Counts=React.createContext(new Map());
export function Badge({app,children}){
  const counts=React.useContext(Counts);
  const total=badgeCount(app,counts);
  return <span className="iconAnchor">{children}{total>0&&<b className="appCount" aria-label={'Уведомлений '+total}>{total>99?'99+':total}</b>}</span>;
}
export const isTerminal=app=>/^nevro\s*terminal(?:\.exe)?$/i.test(app?.name?.trim());
export function AppMark({item}){
  if(isTerminal(item))return <span className="appMark nevroLogo" title={item.name} aria-label={item.name}/>;
  const Glyph=item.appKey==='settings'?Settings:/печат|принтер|print/i.test(item.name)?Printer:/почта|mail/i.test(item.name)?Mail:/безопасност|defender/i.test(item.name)?ShieldCheck:AppWindow;
  return <span className="appMark" title={item.name} aria-label={item.name}>{item.icon?<img onLoad={checkIconContrast} src={item.icon} alt=""/>:<Glyph size="100%"/>}</span>;
}
import {folderColor,colors} from './folderColor.mjs';
import FolderDesign from './FolderDesign';
export {colors};
export function GroupIcon({app,Icon}){
  return <span className="symbol folderIcon" data-clear={folderColor(app.color).endsWith('00')} style={{background:folderColor(app.color)}}>
    {app.children.slice(0,9).map(child=><Icon key={child.id} app={child}/>)}
  </span>;
}

export function ExpandedFolder({app,open,menu,Tile}){
  const children=app.children.slice(0,8);
  const more={children:app.children.slice(8)};
  const overflow=<span className="expandedFace" data-clear={folderColor(app.color).endsWith('00')} style={{backgroundColor:folderColor(app.color)}}>
    <span className="expandDots"><Badge app={more}><Ellipsis size="72%" strokeWidth={3}/></Badge></span>
  </span>;
  return <div className="tile expandedFolder" data-app={app.id}>
    <Tile app={app} open={open} menu={menu} face={overflow}/>
    <div className="inlineGrid">
      {children.map(a=><div className="inlineApp" key={a.id}>
        <Tile app={a} open={open} menu={menu?((entry,x,y)=>menu(entry,x,y,app.id)):null} compact face="child"/>
      </div>)}
    </div>
  </div>;
}
// The first synthesized click after a rapid page swipe can be swallowed.
 // Commit a stationary touch on the original button once, without converting
 // scrolling, cancelled contacts or a drop over a button into an action.
function useFolderTap(){
  const press=React.useRef();
  return {
    onPointerDown(e){
      if(e.pointerType!=='touch')return;
      const button=e.target.closest('button:enabled:not(.tile)');
      press.current=e.isPrimary&&button?{button,id:e.pointerId,x:e.clientX,y:e.clientY}:null;
    },
    onPointerMove(e){
      const p=press.current;
      if(p&&p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>12)p.moved=true;
    },
    onPointerCancel(){press.current=null},
    onPointerUp(e){
      const p=press.current;
      if(!p||p.id!==e.pointerId)return;
      press.current=null;
      if(!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=12&&
        document.elementFromPoint(e.clientX,e.clientY)?.closest('button')===p.button)p.button.click();
      suppressRelease();
    }
  };
}

function Picker({items,save,back,Icon}){
  const touch=useFolderTap();
  const [picked,set]=useState([]),[query,search]=useState('');
  const [busy,wait]=useState(false),[error,warn]=useState('');
  const input=React.useRef(),strip=React.useRef(),list=React.useRef();
  const available=React.useMemo(()=>new Map(items.map(a=>[a.id,a])),[items]);
  // A rescan can remove or conceal a shortcut while the picker is open.
  // Never transfer a selection which now belongs to a different folder.
  const selected=picked.filter(p=>available.has(p.id)&&available.get(p.id).sourceFolder?.id===p.parent);
  const keys=new Set(selected.map(p=>p.id));
  const needle=normal(query);
  const options=needle?items.filter(a=>normal(a.name).includes(needle)):items;
  React.useEffect(()=>{
    if(selected.length!==picked.length)set(selected);
  },[available,picked]);
  React.useLayoutEffect(()=>{list.current.scrollTop=0},[needle]);
  const reveal=React.useRef(false);
  React.useLayoutEffect(()=>{
    if(reveal.current&&strip.current)strip.current.scrollLeft=strip.current.scrollWidth;
    reveal.current=false;
  },[picked]);
  function toggle(a){
    if(busy)return;
    warn('');
    reveal.current=!keys.has(a.id);
    set(keys.has(a.id)?selected.filter(p=>p.id!==a.id):[...selected,{id:a.id,parent:a.sourceFolder?.id}]);
  }
  async function commit(){
    if(busy||!keys.size)return;
    wait(true);
    try{
      if(await save([...keys])!==false){back();return}
    }catch{}
    wait(false);warn('Не удалось сохранить папку. Повторите попытку.');
  }
  return <div className="organize picker" role="dialog" aria-label="Добавить приложения" {...touch}>
    <header>
      <button disabled={busy} aria-label="Отмена" onClick={back}><ChevronLeft/></button>
      <strong aria-live="polite">{keys.size?'Выбрано '+keys.size:'Добавить приложения'}</strong>
      <button disabled={busy||!keys.size} className="accept" onClick={commit}>Готово</button>
    </header>
    <div className="pickSearch"><Search size={20}/>
      <input ref={input} placeholder="Поиск" aria-label="Поиск" value={query} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
      {query&&<button aria-label="Очистить поиск" onClick={()=>{search('');input.current.focus()}}><X size={19}/></button>}
    </div>
    <div className="pickList" ref={list}>{options.map(a=>{
      const checked=keys.has(a.id);
      return <button key={a.id} data-pick-app={a.id} aria-pressed={checked} disabled={busy} onClick={()=>toggle(a)}>
        <Icon app={a}/><span>{a.name}{a.sourceFolder&&<small>Переместить из папки «{a.sourceFolder.name}»</small>}</span>
        <i>{checked&&<Check size={15} strokeWidth={3}/>}</i></button>;
    })}
    {!options.length&&<p role="status">{items.length?'Ничего не найдено':'Нет приложений для добавления'}</p>}</div>
    {keys.size>0&&<div ref={strip} className="pickStrip" role="group" aria-label="Выбранные приложения">
      {selected.map(({id})=>{
        const a=available.get(id);
        return <button key={id} data-unpick={id} aria-label={'Снять выбор · '+a.name} disabled={busy} onClick={()=>toggle(a)}>
          <Icon app={a}/><i><Minus size={14} strokeWidth={3}/></i>
        </button>;
      })}
    </div>}
    {error&&<div role="alert">{error}</div>}
  </div>;
}

export function FolderView({batch,design=false,reveal,pager,cols=3,directTouch=false,locked,folder,options,change,close,open,Icon,Tile,menu}){
  const touch=useFolderTap();
  const [styling,style]=useState(design);
  const [picker,pick]=useState(false),[palette,paint]=useState(false);
  const target=reveal?folder.children.findIndex(a=>a.id===reveal):-1;
  const lastPage=React.useRef(Math.max(0,Math.floor(target/(cols*4))));
  React.useEffect(()=>{
    if(!reveal)return;
    const nodes=document.querySelectorAll('.folderCover .folderGrid[aria-hidden=false] .tile');
    const face=Array.from(nodes).find(n=>n.dataset.app===reveal)?.querySelector('.symbol');
    if(!face)return;
    face.classList.add('finderReveal');
    const timer=setTimeout(()=>face.classList.remove('finderReveal'),1450);
    return ()=>{clearTimeout(timer);face.classList.remove('finderReveal')};
  },[reveal]);
  if(styling){
    const back=()=>design?close():style(false);
    return <FolderDesign {...{folder,Icon,back}} save={async patch=>{
      if(await change({...folder,...patch})===false)return false;
      back();
    }}/>;
  }
  if(picker)return <Picker items={options} Icon={Icon} back={()=>pick(false)} save={async keys=>{
    if(locked||!keys.length)return false;
    const end=Math.floor((folder.children.length+keys.length-1)/(cols*4));
    if(await change({...folder,members:[...folder.members,...keys]},keys)===false)return false;
    lastPage.current=end;
    return true;
  }}/>;
  return <div className="organize folderView" role="dialog" aria-label={folder.name}>
    {batch?<header className="folderBatch" {...touch}>
      <button aria-label="Отменить выбор" onClick={batch.cancel}><X/></button>
      <button aria-label="Выбрать все" aria-pressed={batch.keys.length===folder.children.length} onClick={batch.all}>
        <span>{batch.keys.length===folder.children.length&&<Check size={16}/>}</span>Все</button>
      <strong aria-live="polite">Выбрано {batch.keys.length}</strong>
    </header>:<header {...touch}><input aria-label="Имя папки" placeholder="Имя папки" maxLength={40}
      value={folder.name} onFocus={e=>e.target.select()} onChange={e=>change({...folder,name:e.target.value})}
      onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}
      onBlur={()=>{if(!folder.name.trim())change({...folder,name:'Папка'})}}/>
      <button disabled={locked} aria-label="Добавить в папку" onClick={()=>pick(true)}><Plus/></button>
      <button aria-label="Цвет папки" aria-expanded={palette} onClick={()=>paint(!palette)}><i style={{background:folderColor(folder.color)}}/></button>
      <button aria-label="Закрыть папку" onClick={close}><X/></button>
    </header>}
    {!batch&&palette&&<div className="tones" {...touch}>{colors.map((color,i)=><button key={i} aria-label={'Цвет '+(i+1)} onClick={()=>{change({...folder,color:i});paint(false)}}><i style={{background:color}}>{i===folder.color&&<Check size={18}/>}</i></button>)}<button aria-label="Настройки папки" onClick={()=>{paint(false);style(true)}}><i className="rainbow"/></button></div>}
    <FolderPages lastPage={lastPage} pager={pager} cols={cols} items={folder.children} render={a=>
      <Tile key={a.id} app={a} selected={batch?.keys.includes(a.id)} open={batch?batch.toggle:open}
        menu={batch?null:menu} face={directTouch?'child':null}/>}/>
    {batch&&<div className="folderBatchActions">
      {batch.copy&&<button onClick={batch.copy}><Home size={21}/>На главный экран</button>}
      <button data-folder-out onClick={batch.take}><CircleMinus size={21}/>Убрать из папки</button>
      <button data-folder-create disabled={batch.keys.length<2||batch.keys.length===folder.members.length}
        onClick={batch.create}><FolderPlus size={21}/>Создать папку</button>
    </div>}
  </div>;
}

