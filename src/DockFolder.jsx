import {liftDelay,feedbackDelay} from './touchTiming.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {locations} from './WindowPlacement';
import {Columns2,ChevronLeft,PictureInPicture2,CircleMinus,PinOff,X,Info,Check,AppWindow,Trash2,Pin} from 'lucide-react';
import {usePanelBadges} from './usePanelBadges';
import {useAppearance} from './Appearance';
import {reorderFolder} from './FolderPages';
import {FolderView,Counts} from './Organize';
import {concealed,useHiddenApps} from './HiddenApps';
import {suppressRelease} from './usePanelSwipe';
import {AppActions} from './EdgeTasks.jsx';
import {zoneAt} from './dropZone.mjs';
import './dock-folder.css';

const api=window.androidShell;
export function dockVisible(w,hidden){
  if(concealed(hidden,w.baseKey||w.appKey))return null;
  if(!w.members)return w;
  const children=w.children.filter(a=>!concealed(hidden,a.id));
  return children.length?{...w,children}:null;
}

export function WindowChoices({choices,send,locked,info}){
  const [selection,pick]=useState(null);
  const target=selection&&[...choices,info?.selectedWindow].find(w=>w?.id===selection.id&&w.instance===selection.instance);
  useEffect(()=>{
    if(!selection)return;
    if(!target){pick(null);return}
    const back=e=>{e.preventDefault();e.stopImmediatePropagation();pick(null)};
    window.addEventListener('shade-back',back,true);
    return ()=>window.removeEventListener('shade-back',back,true);
  },[selection,target]);
  if(target){
    const open=zone=>send({action:'place-window',id:target.id,instance:target.instance,zone});
    return <div className="dockWindowActions">
      <header><button aria-label="Назад" onClick={()=>pick(null)}><ChevronLeft/></button>
        <strong>{target.title||selection.title||info?.name}</strong>
      </header>
      <div role="group" aria-label="Разделить экран">{locations.map(([side,name,Icon])=>
        <button role="menuitem" key={side} data-side={side} onClick={()=>open(side)}><Icon/>{name}</button>)}</div>
      <button role="menuitem" data-place="popup" onClick={()=>open('popup')}><PictureInPicture2/>Во всплывающем окне</button>
    </div>;
  }
  return <>{!choices.length&&info?.selectedWindow?.instance&&<button role="menuitem" data-window-menu
    onClick={()=>pick(info.selectedWindow)}><Columns2/>Размещение окна</button>}
    {!!choices.length&&<div className="pinWindows" role="group" aria-label="Окна приложения">
      {choices.map(row=><div key={row.id} className="pinWindow" data-chosen={row.selected||undefined}>
        <button role="menuitem" onClick={()=>send({action:'window',id:row.id,instance:row.instance})} title={row.title}>
          {row.selected?<Check/>:<AppWindow/>}
          <span><strong>{row.title}</strong><small>{row.desk?'Рабочий стол '+row.desk:'Главный экран'}{row.minimized?' · Свёрнуто':''}</small></span>
        </button>
        {row.instance&&<button className="pinPlace" role="menuitem" data-window-menu
          aria-label={'Размещение окна · '+row.title} onClick={()=>pick(row)}><Columns2/></button>}
        {row.canPin&&!locked&&<button role="menuitem" className="pinSeparate" title="Закрепить окно отдельно"
          aria-label={'Закрепить окно отдельно · '+row.title} onClick={()=>send({action:'pin-window',id:row.id,instance:row.instance})}><Pin/></button>}
        <button role="menuitem" className="pinClose" title="Закрыть окно" aria-label={'Закрыть окно · '+row.title}
          onClick={()=>send({action:'close-window',id:row.id,instance:row.instance})}><X/></button>
      </div>)}
    </div>}</>;
}

export function DockFolder({item,Icon,Tile,close,DropPreview}){
  const [hidden]=useHiddenApps();
  const {folderCols,locked}=useAppearance(false).prefs;
  const pager=useRef(null);
  const [model,show]=useState(item),[catalog,apps]=useState([]);
  const [menu,choose]=useState(null),[error,warn]=useState('');
  const [drag,lift]=useState(null);
  const state=useRef(null),latest=useRef(item),dirty=useRef(false);
  const badges=usePanelBadges((item.counts||[]).map(([appKey,count])=>({appKey,count})));
  const info=menu?.info,choices=info?.choices||[];
  const menuHeight=166+52*((menu?.a.actions?.length||0)+Number(!!info?.selectedWindow?.instance&&!choices.length)+Number(!!info?.removable)+Number(!!info?.running&&!choices.length))+58*Math.min(choices.length,4);
  const id=item.appKey;
  const change=(op,data)=>api.dockFolder(op,id,data);
  const childKey=menu?.a.id;
  useEffect(()=>{
    if(!childKey)return;
    let live=true;
    api.dockFolder('inspect-member',id,{key:childKey}).then(info=>{
      if(live&&info?.appKey===childKey)choose(old=>old?.a.id===childKey?{...old,info}:old);
    }).catch(()=>{if(live)warn('Не удалось проверить окна приложения')});
    return ()=>{live=false};
  },[id,childKey]);
  async function send(command){
    if(!info)return;
    choose(null);saveName();
    const ok=await change('member-action',{key:childKey,ticket:info.ticket,command}).catch(()=>false);
    if(!ok&&command!=='uninstall')warn('Действие недоступно. Откройте меню ещё раз');
  }
  const cancel=()=>{
    if(state.current?.home)api.folderHome('cancel',id,state.current.key);
    pager.current?.settle();state.current=null;lift(null);
  };
  useEffect(()=>{
    let active=true,updated=false;
    const off=api.listen(data=>{
      if(Array.isArray(data?.catalog)){updated=true;apps(data.catalog)}
    });
    api.getApps().then(items=>{if(active&&!updated)apps(items)})
      .catch(()=>{if(active&&!updated)warn('Не удалось загрузить список приложений')});
    window.addEventListener('blur',cancel);
    return ()=>{active=false;off();window.removeEventListener('blur',cancel);if(state.current?.home)api.folderHome('cancel',id,state.current.key)};
  },[]);
  useEffect(()=>{
    const back=e=>{
      if(state.current?.mode==='drag'){e.preventDefault();suppressRelease();cancel();return}
      if(menu){e.preventDefault();choose(null);return}
      const child=document.querySelector('.dockFolder [data-cancel-design],.dockFolder .picker [aria-label="Отмена"],.dockFolder [aria-expanded="true"]');
      if(child){e.preventDefault();child.click();}
    };
    window.addEventListener('shade-back',back);
    return ()=>window.removeEventListener('shade-back',back);
  },[menu]);
  useEffect(()=>{
    if(!error)return;
    const timer=setTimeout(()=>warn(''),feedbackDelay(3200));return ()=>clearTimeout(timer);
  },[error]);
  const folder=dockVisible(model,hidden);
  const options=catalog.filter(a=>!model.members.includes(a.id)&&!concealed(hidden,a.id)).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  const write=next=>{
    dirty.current=false;
    const {name,color,members}=next;
    return change('update',{name,color,members}).catch(()=>false).then(ok=>{
      if(!ok&&latest.current===next){latest.current=model;show(model);warn('Не удалось сохранить папку');}
      return ok;
    });
  };
  function update(next){
    const all=new Map([...catalog,...model.children].map(a=>[a.id,a]));
    next={...next,children:next.members.map(k=>all.get(k)).filter(Boolean)};
    latest.current=next;show(next);
    if(next.name!==model.name&&document.activeElement?.matches('.dockFolder [aria-label="Имя папки"]'))dirty.current=true;
    else return write(next);
  }
  function saveName(){
    if(!dirty.current)return;
    const next={...latest.current,name:latest.current.name.trim()||'Папка'};
    latest.current=next;show(next);write(next);
  }
  async function release(key,operation='extract'){
    choose(null);saveName();
    if(!await change(operation,key))warn(operation==='extract'?'Освободите место в избранном':'Не удалось изменить папку');
  }
  function down(e){
    const s=state.current;
    if(s&&e.pointerType==='touch'&&!e.isPrimary){
      if(s.home&&!s.turn){
        s.turn={id:e.pointerId,home:true};
        e.currentTarget.setPointerCapture(e.pointerId);
        api.folderHome('pan-start',id,s.key,e.clientX,e.clientY);
      }else if(!s.placing&&!s.home&&!s.turn&&pager.current?.count>1&&(s.mode==='drag'||menu)){
        s.mode='drag';s.turn={id:e.pointerId,x:e.clientX,y:e.clientY};
        pager.current.stop();
        e.currentTarget.setPointerCapture(s.id);e.currentTarget.setPointerCapture(e.pointerId);
        choose(null);lift({key:s.key,x:s.x,y:s.y});
      }
      e.stopPropagation();e.preventDefault();return;
    }
    const tile=e.target.closest('.folderGrid [data-app]');
    if(!tile||e.button!==0||e.isPrimary===false)return;
    state.current={key:tile.dataset.app,bounds:tile.closest('.folderView').getBoundingClientRect(),x:e.clientX,y:e.clientY,start:Date.now(),delay:liftDelay(),id:e.pointerId};
    tile.setPointerCapture?.(e.pointerId);
  }
  function move(e){
    const s=state.current;
    if(s?.turn?.id===e.pointerId){
      if(s.turn.home)api.folderHome('pan-move',id,s.key,e.clientX,e.clientY);
      else pager.current?.second(s.turn,e);
      return;
    }
    if(!s||e.pointerId!==s.id)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(!s.mode&&Math.hypot(dx,dy)<10)return;
    if(!s.mode){
      s.mode=e.pointerType==='touch'&&Date.now()-s.start<s.delay?'scroll':'drag';
      suppressRelease();choose(null);
    }
    if(s.mode==='scroll')return;
    const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-app]')?.dataset.app;
    // A long-press menu still covers the icon until the next paint. Hit
    // testing that layer would turn an in-folder reorder into a drag out.
    const b=s.bounds;
    const outside=e.clientX<b.left||e.clientX>=b.right||e.clientY<b.top||e.clientY>=b.bottom;
    // Once lifted out of an app's dock folder, the finger owns the window
    // placement preview, even if it returns to the centre of the screen.
    if(outside&&!s.turn&&item.fromHome===false){
      if(item.placeWindow&&!/^(pair|action):/.test(s.key))s.placing=true;
      else s.cannotPlace=true;
    }
    if(s.home||outside&&!s.turn&&item.fromHome===true&&api.folderHome&&!locked){
      pager.current?.stop();
      api.folderHome(s.home?'move':'start',id,s.key,e.clientX,e.clientY);
      s.home=true;
      lift({key:s.key,home:true,x:e.clientX,y:e.clientY});
      return;
    }
    if(outside||s.turn||s.placing)pager.current?.stop();else pager.current?.hover(e.clientX,e.clientY);
    lift({key:s.key,x:e.clientX,y:e.clientY,dest,outside,placing:s.placing,cannotPlace:s.cannotPlace});
  }
  function up(e){
    const s=state.current;
    if(s?.turn?.id===e.pointerId){
      if(s.turn.home)api.folderHome('pan-end',id,s.key,e.clientX,e.clientY);
      else if(!s.turn.done)pager.current?.finish();
      s.turn=null;return;
    }
    if(!s||s.id!==e.pointerId)return;
    if(s.home){
      const dock=e.clientY>=innerHeight&&e.clientY<innerHeight+60&&e.clientX>=0&&e.clientX<innerWidth;
      suppressRelease();
      if(dock){
        cancel();release(s.key);
      }else{
        s.home=false;cancel();saveName();
        api.folderHome('drop',id,s.key,e.clientX,e.clientY);
      }
      return;
    }
    cancel();
    if(!s.mode)return;
    suppressRelease();
    if(s.mode!=='drag')return;
    if(s.placing){
      const x=e.clientX,y=e.clientY,zone=zoneAt(x,y,innerWidth,innerHeight);
      if(zone!=='cancel'){
        saveName();
        change('place',{key:s.key,x,y,zone}).catch(()=>false).then(ok=>{
          if(!ok)warn('Не удалось разместить окно');
        });
      }
      return;
    }
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    if(!hit?.closest('.folderView')){
      if(item.fromHome!==false&&e.clientX>=0&&e.clientX<innerWidth&&e.clientY>=innerHeight&&e.clientY<innerHeight+60)release(s.key);
    }else{
      const members=reorderFolder(model.members,s.key,hit,e);
      if(members)update({...model,members});
    }
  }
  function interrupted(e){
    const s=state.current;
    if(s?.turn?.home&&s.turn.id===e.pointerId){
      api.folderHome('pan-cancel',id,s.key,0,0);s.turn=null;
    }else if(s?.id===e.pointerId)cancel();
  }
  if(!folder)return <div className="dockFolder" onClick={close}/>;
  return <Counts.Provider value={badges}><div className="dockFolder" data-placing={drag?.placing||drag?.home||undefined} onPointerDownCapture={down} onPointerMoveCapture={move}
    onPointerUpCapture={up} onPointerCancel={interrupted} onLostPointerCapture={e=>{if(state.current?.turn?.home||state.current?.mode==='drag'&&!state.current.turn)interrupted(e)}} onBlurCapture={saveName}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <FolderView design={item.design} pager={pager} cols={folderCols} directTouch {...{folder,options,Icon,Tile,close}} change={update}
      open={a=>{if(!menu)change('launch',a.id)}} menu={(a,x,y)=>{if(!state.current?.mode)choose({a,x,y})}}/>
    {drag?.placing&&<DropPreview drop={{x:drag.x,y:drag.y,zone:zoneAt(drag.x,drag.y,innerWidth,innerHeight),
      splitAxis:item.splitAxis,item:folder.children.find(a=>a.id===drag.key)}}/>}
    {drag&&!drag.placing&&!drag.home&&<div className="dockLift" style={{left:drag.x,top:drag.y}}><Icon app={folder.children.find(a=>a.id===drag.key)}/></div>}
    {drag?.outside&&!drag.placing&&<div role="status" className="dockHint">{drag.cannotPlace?'Разделение экрана недоступно':'Вынести в избранное'}</div>}
    {menu&&<div className="dockChoices" onClick={e=>{if(e.target===e.currentTarget)choose(null)}}>
      <div role="menu" className="dockPopover" aria-label={menu.a.name} style={{'--menuHeight':menuHeight+'px',left:Math.max(8,Math.min(innerWidth-284,menu.x-138)),top:Math.max(8,Math.min(innerHeight-menuHeight,menu.y>menuHeight+20?menu.y-menuHeight:menu.y+28)),'--tip':'138px'}}>
        <header><Icon app={menu.a}/><strong>{menu.a.name}</strong>
          {info?.hasDetails&&<button className="pinInfo" role="menuitem" aria-label="О приложении" onClick={()=>send('details')}><Info/></button>}
        </header>
        <AppActions app={menu.a} close={()=>choose(null)} fail={warn}/>
        <WindowChoices info={info} choices={choices} send={send} locked/>
        {info?.running&&!choices.length&&<button role="menuitem" data-close-member onClick={()=>send('close')}><X/>Закрыть</button>}
        <button role="menuitem" data-extract-member onClick={()=>release(menu.a.id)}><CircleMinus/>Убрать из папки</button>
        <button role="menuitem" onClick={()=>release(menu.a.id,'unpinMember')}><PinOff/>Убрать из избранного</button>
        {info?.removable&&<button role="menuitem" data-uninstall-member onClick={()=>send('uninstall')}><Trash2/>{menu.a.desktopFile?'Удалить файл':'Удалить приложение'}</button>}
      </div>
    </div>}
    {error&&<div role="alert" className="dockHint">{error}</div>}
  </div></Counts.Provider>;
}
