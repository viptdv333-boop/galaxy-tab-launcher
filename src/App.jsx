import {shortcutGrid,focusShortcut,moveShortcutFocus} from './shortcutKeys.mjs';
import {createPageWheel} from './pageWheel.mjs';
import {formatLocale} from './locale-format.mjs';
import {translate,useLocale} from './locale.mjs';
import BatteryIndicator from './BatteryIndicator';
import {dockTrack} from './dockTrack.mjs';
import {dockPlace,insertPins,previewPins,freePin,pinBase} from './dockInsert.mjs';
import {useFileTiles,fileSlot,FileTile,FileChoices,FileActions,includesFile} from './HomeFiles';
import {cancelWidth,cancelHeight} from './dropZone.mjs';
import {localSetting} from './settingsRoutes.mjs';
import {Touchpad,Timer as SessionTimer,Coffee as SessionCoffee,Pause as SessionPause} from 'lucide-react';
import {accessTools,useQuickAccess} from './QuickAccess';
import {QuickGrid,readRows} from './QuickGrid';
import {doubleTap} from './doubleTap.mjs';
import {liftDelay,holdDelay,feedbackDelay,touchContext} from './touchTiming.mjs';
import {ShortcutWindows,WindowPositions} from './WindowPlacement';
import DockToHome from './DockToHome';
import {checkIconContrast} from './iconContrast';
import {useHomePull} from './useHomePull';
import HomeMode from './HomeMode.jsx';
import {canonicalPages,prunePages,pruneFolder,removedTile} from './uninstalled.mjs';
import {screenKey,modeKey,commitMode,fillHome} from './homeMode.mjs';
import {Finder,useFinder,fileMatches,RecentQueries,FinderOptions,FinderSources,useWindowMatches} from './Finder';
import {normal,matchSettings} from './settingsIndex';
import AlphabetDrawer from './AlphabetDrawer';
import {repeatOptions} from './noticeRepeat.mjs';
import {noticeEntry} from './noticePages.mjs';
import {dismissKeys,useAutoKeys} from './TouchKeyboard';
import {useQuiet} from './useQuiet';
import {visibleDuringQuiet} from './quiet.mjs';
import QuietPage from './QuietPage';
import {VpnPage,TunIndicator,useVpnStatus} from './VpnPage';
import {useQuickState,Hotspot,RotationLock} from './QuickState';
import {VolumeSlider} from './VolumeSlider';
import {useControls,useRadioStatus} from './useControls';
import React,{useState,useEffect,useRef} from 'react';
import {MoreApps,DrawerSelection,useDrawerTools,sortDrawer} from './DrawerTools';
import {HiddenApps,concealed,useHiddenApps} from './HiddenApps';
import {useTheme} from './useTheme';
import {actionTiles,decodeAction} from './actionShortcuts.mjs';
import {AppActions,ActionSymbol} from './EdgeTasks.jsx';
import ShortcutMenu from './ShortcutMenu';
import ShortcutNotices from './ShortcutNotices';
import {FileChip} from './FileActivity';
import {RecordingChip,useRecording} from './RecordingNotice';
import Notifications,{StatusIcons,useNoticePrefs} from './Inbox';
import {useMedia,MediaStrip,MediaPage} from './Media';
import EdgeApps from './EdgeApps';
import {dockContacts} from './multiGesture.mjs';
import {DeskSwitch,DeskActionPage,CornerPage,MultiWindowSettings,DexIcon,useDeskSwitch,rememberDesk,savedDesks} from './DeskSwitch';
import Recents,{CaptionDestination} from './Recents';
import {ShortcutInfo,ShortcutClose} from './ActiveApps';
import PageEditor from './PageEditor';
import {DockFolder,dockVisible,WindowChoices} from './DockFolder';
import {NavBackBands} from './NavBackBands';
import {NavigationSettings,keys as navKeys,names as navNames,Glyph as NavGlyph} from './Navigation';
import {badgeKeys} from './badgeKeys.mjs';
import {pairTile,decodePair,addPair} from './appPairs.mjs';
import {clearJoin,hoverJoin,releasedJoin} from './folderDrop';
import {folderOptions,updateDrawerGroup,updateHomeGroup,takeHomeMembers,takeDrawerMembers,isGroup,groupOf,simplify,moveShortcut,copyToHome,placeApp,extractShortcut,extractDrawer} from './folders';
import {reorderFolder} from './FolderPages';
import {Counts,Badge,GroupIcon,FolderView,ExpandedFolder,isTerminal} from './Organize';
import {appTile,useQuickApps} from './QuickApps';
import {readCompact} from './CompactPanel';
import {PanelEditor,RadioPage,HoldButton,joined,panelSections} from './PanelTools';
import {usePanelSwipe} from './usePanelSwipe';
import {placementHints,rotatePages,fitsOtherGrid,fitPages,isWidget,widgetLayout,arrange,isLargeTile,expandedFolder,resizeFolder} from './layout';
import {Live,useDeviceTime,WidgetFace,Widget,WidgetLibrary,WidgetMenu,StackEditor,DesktopSettings,Selection,stepWidget} from './Widgets';
import {GridPicker} from './GridPicker';
import {suppressRelease} from './usePanelSwipe';
import {Appearance,useAppearance} from './Appearance';
import {
  Search, Leaf, RotateCwSquare, ScreenShare, Maximize2, Minimize2, Video, Keyboard, ChevronDown, ChevronRight, Wifi, WifiOff, Bluetooth, Volume2, VolumeX, Battery, Sun, Bell, Settings,
  Folder, FolderOpen, Calculator, Power, ChevronLeft, Square, Columns3, X, Moon, Plane,
  Info, Gamepad2, ArrowUpRight, AppWindow, Pin, Trash2, PinOff, Monitor, GripVertical, SlidersHorizontal, Home, Check, BellOff, MapPin, Mouse, HardDrive, Cast, SunMoon, Accessibility, Radio, Network, MonitorSmartphone, RefreshCw, Palette, Pencil, CircleMinus, List, Headphones, Tablet, Scan, LogOut, User, CircleHelp
} from 'lucide-react';

const api=window.androidShell;
const isBar=location.hash==='#bar', preview=!api||location.hash==='#preview';
const builtins={files:Folder,settings:Settings,calc:Calculator};

const byKey=(apps,key)=>apps.find(item=>item.id===key || item.name===key);
import {clock,is24,subscribeClock} from './clock.mjs';
const day=now=>now.toLocaleDateString(formatLocale(),{weekday:'short',day:'numeric',month:'short'}).replaceAll('.','');
function positions(mode,only){
  try{return JSON.parse(localStorage.getItem(screenKey(only,'positions.'+mode)));}catch{return null;}
}
function read(key,initial){
  try{const value=JSON.parse(localStorage.getItem(key));return Array.isArray(value)?value:initial;}catch{return initial;}
}
const Icon=React.memo(function Icon({app}){
  const Symbol=builtins[app.id]||AppWindow;
  const [failed,setFailed]=useState(false);
  if(app.homeFile)return <FileTile type={app.homeFile}/>;
  if(app.command)return <ActionSymbol app={app} Icon={Icon}/>;
  if(app.parts)return <span className={'symbol appPair axis-'+app.axis} data-layout={app.shape} data-missing={app.missing||undefined}>
    {app.parts.map((child,i)=><Icon key={i} app={child}/>)}
  </span>;
  if(isTerminal(app))return <span className="symbol nevroLogo"/>;
  if(app.members)return <GroupIcon app={app} Icon={Icon}/>;
  if(!builtins[app.id]&&(!app.icon||failed)){
    const text=app.name||app.title||'?';
    return <span className="symbol monogram" style={{'--hue':(text.charCodeAt(0)*43+text.length*11)%360}}>{text.slice(0,2).toUpperCase()}</span>;
  }
  return <span className={'symbol '+(builtins[app.id]?app.id:app.icon?'native'+(['Google Chrome','Telegram','YouTube','WeChat','Microsoft Edge','Firefox'].includes(app.name)?' pad':''):'fallback')}>
    {app.id==="calc"?<b className="keys"><i>+</i><i>=</i><i>−</i></b>:app.name==="YouTube"&&!app.icon?<b className="youtube">▶</b>:app.icon&&!builtins[app.id]?<img draggable="false" onLoad={checkIconContrast} onError={()=>setFailed(true)} src={app.icon} alt=""/>:<Symbol size="62%" strokeWidth={2.15}/>}
  </span>;
});
function Tile({app,open,menu,compact=false,move,selected,face}){
  const hold=useRef(),skip=useRef(false),start=useRef();
  const cancel=()=>clearTimeout(hold.current);
  useEffect(()=>cancel,[]);
  const context=e=>{
    e.preventDefault();e.stopPropagation();if(touchContext(e))return;cancel();
    if(menu){skip.current=true;suppressRelease();menu(app,e.clientX,e.clientY);}
  };
  return <button className={compact?'mini':'tile'} aria-pressed={selected} aria-label={(selected==null?'Открыть ':'Выбрать ')+app.name} data-app={app.id} title={app.name}
    draggable={false}
    onPointerDown={e=>{
      skip.current=false;cancel();if(e.button!==0)return;
      const {clientX:x,clientY:y}=e;start.current=[x,y];
      if(!menu)return;
      if(e.pointerType==='touch'&&!e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.setPointerCapture?.(e.pointerId);
      hold.current=setTimeout(()=>{skip.current=true;suppressRelease();menu(app,x,y);},holdDelay());
    }} onPointerMove={e=>{if(start.current&&Math.hypot(e.clientX-start.current[0],e.clientY-start.current[1])>10)cancel();}}
    onPointerLeave={cancel} onPointerUp={e=>{
      cancel();
      // Launch on the first completed touch, even when Windows drops the click.
      if(e.pointerType==='touch'&&e.isPrimary!==false&&!skip.current&&start.current&&
         Math.hypot(e.clientX-start.current[0],e.clientY-start.current[1])<10){
        skip.current=true;suppressRelease();open(app);
      }
      start.current=null;
    }} onPointerCancel={()=>{cancel();start.current=null;}} onContextMenu={context}
    onClick={e=>{if(!skip.current||e.detail===0)open(app);skip.current=false;}}>
      {face&&face!=='child'?face:<Badge app={app}><Icon app={app}/></Badge>}{!compact&&<span className="label">{app.name}</span>}
      {selected!=null&&<span className="drawerMark">{selected&&<Check size={15} strokeWidth={3}/>}</span>}
  </button>;
}
function Key({title,children,onClick,kind='',hint=true,...props}){
  return <button title={hint?title:undefined} aria-label={title} className={'key '+kind} onClick={onClick} {...props}>{children}</button>;
}

const starter=[
  {0:'files',1:'settings',2:'calc'}
];

const blank=(size=72)=>Array(size).fill(null);
function initialPages(only=false){
  const saved=read(screenKey(only,'pages'),[]);
  if(saved.length&&saved.every(x=>Array.isArray(x)&&x.length>=9&&x.length<=72))return saved;
  const pages=starter.map(layout=>Object.assign(blank(),layout));
  const old=read('dex.desktop',[]);
  if(old.length)pages.unshift(Object.assign(blank(),old.slice(0,72)));
  return pages;
}
const wrap=(n,count)=>count?((n%count)+count)%count:0;
function Carousel({count,index,kind,render,direction}){
  const root=useRef(),last=useRef(index);
  React.useLayoutEffect(()=>{
    const el=root.current,from=last.current;
    last.current=index;
    if(index===from||count<2)return;
    const offset=Number(el.dataset.offset||0);
    const sign=direction?.current||-Math.sign(offset)||Math.sign(index-from);
    if(direction)direction.current=0;
    el.style.transform='';
    delete el.dataset.offset;
    el.getAnimations?.().forEach(a=>a.cancel());
    el.animate?.([{transform:'translate3d('+(el.clientWidth*sign+offset)+'px,0,0)'},{transform:'translate3d(0,0,0)'}],
      {duration:235,easing:'cubic-bezier(.2,.75,.23,1)'});
  },[index,count]);
  return <div className={'viewport '+kind}><div className="track" ref={root}>
    {(count>1?[-1,0,1]:[0]).map(delta=>{
      const n=wrap(index+delta,count);
      return <div key={delta} className="slide" aria-hidden={delta!==0} inert={delta!==0} style={{left:(100*delta)+'%'}}>
        {render(n,delta===0)}
      </div>;
    })}
  </div></div>;
}
function Pages({count,index,go,home=-1,search}){
  const row=useRef(null);
  React.useLayoutEffect(()=>{
    const bar=row.current,selected=bar?.children[index];
    if(!selected||bar.scrollWidth<=bar.clientWidth)return;
    const box=selected.getBoundingClientRect(),outer=bar.getBoundingClientRect();
    if(box.left<outer.left+12||box.right>outer.right-12)
      bar.scrollTo({left:bar.scrollLeft+box.left+box.width/2-outer.left-outer.width/2,behavior:'smooth'});
  },[count,index]);
  return <div className="pages" ref={row}>{Array.from({length:count},(_,i)=>
    <button key={i} onClick={()=>go(i)} aria-current={i===index?'page':undefined} aria-label={'Страница '+(i+1)}>
      {i===home?<Home fill="currentColor" size={11}/>:<i/>}
    </button>)}
    {search&&<button className="homeFinder" aria-label="Поиск на главном экране" onClick={search}><Search size={19} strokeWidth={2.4}/></button>}
    </div>;
}
function Bar({remotePad,dock,reminder,action,switchTo,capture,feedback,prefs,combine,gestures,onDesktop}){
  const [temporary,reveal]=useState(false);
  const timeout=useRef();
  const handle=gestures&&onDesktop&&!temporary;
  useEffect(()=>{
    if(!isBar||!api?.navigationBounds)return;
    const nav=document.querySelector('.bar .navigation');
    if(!nav)return;
    const send=()=>{
      const buttons=[...nav.querySelectorAll('button')].map(n=>{
        const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
      }).filter(r=>r.width>0&&r.height>0);
      if(buttons.length)api.navigationBounds(buttons);
    };
    const observer=new ResizeObserver(send);observer.observe(nav);
    for(const button of nav.querySelectorAll('button'))observer.observe(button);
    window.addEventListener('resize',send);send();
    return ()=>{observer.disconnect();window.removeEventListener('resize',send)};
  },[handle,prefs.backFirst,prefs.navLeft,onDesktop]);
  const restore=()=>{
    clearTimeout(timeout.current);
    timeout.current=setTimeout(()=>reveal(false),4500);
  };
  useEffect(()=>{
    const reset=()=>{clearTimeout(timeout.current);reveal(false)};
    reset();
    document.addEventListener('visibilitychange',reset);
    return ()=>{clearTimeout(timeout.current);document.removeEventListener('visibilitychange',reset)};
  },[gestures]);
  useEffect(()=>{
    if(isBar)api?.dockGesture?.(prefs.navCycle?'cycle-on':'cycle-off');
  },[prefs.navCycle]);
  useEffect(()=>{
    if(!isBar||!api?.dockContact)return;
    const contacts=new Set();
    const down=e=>{contacts.add(e.pointerId);api.dockContact(true)};
    const up=e=>{if(contacts.delete(e.pointerId)&&!contacts.size)api.dockContact(false)};
    const clear=()=>{if(contacts.size){contacts.clear();api.dockContact(false)}};
    const handlers={pointerdown:down,pointerup:up,pointercancel:up,visibilitychange:clear};
    for(const [type,fn] of Object.entries(handlers))window.addEventListener(type,fn,true);
    return ()=>{clear();for(const [type,fn] of Object.entries(handlers))window.removeEventListener(type,fn,true)};
  },[]);
  const signature=dock.map(w=>w.appKey).join('|');
  const previewing=dock.some(w=>w.preview);
  useEffect(()=>{
    if(!isBar||previewing||!api?.dockBounds)return;
    const row=document.querySelector('.shortcuts');
    if(!row)return;
    const send=()=>api.dockBounds([...row.querySelectorAll('[data-favorite]')].map(button=>{
      const {left,right}=button.getBoundingClientRect();
      return {id:button.dataset.favorite,left,right};
    }));
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(send):null;observer?.observe(row);
    send();window.addEventListener('resize',send);row.addEventListener('scroll',send);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',send);row.removeEventListener('scroll',send)};
  },[signature,prefs.navLeft,previewing]);
  const counts=React.useContext(Counts);
  function openPin(w,button){
    if(!w.members)return switchTo(w.id,isBar?w.minimizeId:undefined);
    const box=button.getBoundingClientRect();
    api.dockFolder('open',w.appKey,box.left+box.width/2,[...badgeKeys(w)].map(k=>[k,counts.get(k)]));
  }
  const recentTap=useRef(-Infinity);
  function press(name,e,direct=false){
    const at=e.timeStamp;
    const touch=isBar&&name==='recent'&&(direct||e.detail>0);
    const twice=touch&&at>=recentTap.current&&at-recentTap.current<=350;
    recentTap.current=touch&&!twice?at:-Infinity;
    action(twice?'previous':name);
  }
  const [contacts]=useState(dockContacts);
  const gesture=useRef(null),swiped=useRef(false),longHome=useRef();
  const stopDrag=()=>{
    const p=gesture.current;gesture.current=null;
    clearTimeout(longHome.current);
    p?.pinTrack?.stop();
    clearTimeout(p?.combineTimer);
    clearTimeout(p?.hintTimer);
    p?.strip?.removeAttribute('data-stage');
    if(p?.rail){p.rail.removeAttribute('data-sliding');p.rail.style.removeProperty('--offset')}
    p?.dest?.classList.remove('insertHere','combineHere');
    p?.favorite?.removeAttribute('data-away');
    if(p?.drag)p.drag('cancel',p.key);
  };
  function markPin(p,x,y,resting){
    const {dest,merge}=p.pinTrack.target(x,y);
    const allow=!!(dest&&merge&&resting&&!prefs.locked&&api.dockFolder);
    if(dest===p.dest&&p.allow===allow)return;
    clearTimeout(p.combineTimer);p.combine=false;p.allow=allow;
    p.dest?.classList.remove('insertHere','combineHere');p.dest=dest;
    if(!dest||prefs.locked)return;
    dest.classList.add('insertHere');
    if(allow)p.combineTimer=setTimeout(()=>{
      if(gesture.current!==p||p.dest!==dest||p.lifted||!dest.isConnected)return;
      p.combine=true;dest.classList.replace('insertHere','combineHere');
    },360);
  }
  const lift=(e,p,release=false)=>{
    if(!p.drag||!p.lifted&&(e.clientY>-5||p.y-e.clientY<23))return false;
    p.pinTrack?.stop();
    clearTimeout(p.combineTimer);
    p.dest?.classList.remove('insertHere','combineHere');
    swiped.current=true;
    const now=performance.now();
    if(!p.lifted||now-p.frame>=14||release){
      if(p.drag===api.dockHome)p.favorite.dataset.away='1';
      p.drag('move',p.key,e.clientX,e.clientY);
      p.lifted=true;p.frame=now;
    }
    if(release)p.drag('drop',p.key,e.clientX,e.clientY);
    return true;
  };
  const manage=button=>{
    if(!button?.isConnected||button.disabled)return;
    if(gesture.current)gesture.current.managed=true;
    swiped.current=true;
    const box=button.getBoundingClientRect();
    api.favoriteMenu(button.dataset.favorite,box.left+box.width/2);
  };
  useEffect(()=>stopDrag,[]);
  return <nav className={prefs.navLeft?'bar navLeft':'bar'} aria-label="Панель DeX"
    onPointerDownCapture={e=>{
      stopDrag();
      if(temporary)restore();
      const control=e.target.closest('[data-nav],[data-dock-tap],[data-gesture-handle]');
      const nav=control?.dataset.nav;
      if(nav!=='recent'||e.isPrimary===false)recentTap.current=-Infinity;
      if(contacts.down(e)||e.isPrimary===false){swiped.current=true;return;}
      swiped.current=false;
      const favorite=e.target.closest('[data-favorite]');
      if(favorite&&e.button===0)longHome.current=setTimeout(()=>manage(favorite),holdDelay());
      if(e.pointerType==='touch'&&e.target.closest('[aria-label="Домой"]')){
        longHome.current=setTimeout(()=>{gesture.current=null;swiped.current=true;action('quick');},holdDelay());
      }
      if(isBar&&e.pointerType==='touch'&&!e.target.closest('button')){
        longHome.current=setTimeout(()=>{
          gesture.current=null;swiped.current=true;api.dockGesture?.('settings');
        },holdDelay());
      }
      const key=favorite?.dataset.favorite;
      const homeSurface=document.documentElement.classList.contains('onDesktop');
      const drag=isBar&&key&&e.button===0&&!favorite.disabled&&(homeSurface?api?.dockHome:
        !key.startsWith('folder:')&&!key.startsWith('action:')&&!decodePair(key)&&api?.dockDrag);
      const rail=isBar&&e.pointerType==='touch'&&!control?.dataset.dockTap&&e.target.closest('.navigation');
      gesture.current=e.pointerType==='touch'||favorite?{x:e.clientX,y:e.clientY,time:Date.now(),id:e.pointerId,favorite,drag,key,nav,control,rail,strip:control?.hasAttribute('data-gesture-handle')?control:null}:null;
      if(favorite&&e.button===0&&!favorite.disabled){
        gesture.current.pinTrack=dockTrack(favorite,e.pointerType==='touch'?liftDelay():0);
        if(favorite.hasPointerCapture?.(e.pointerId)===false)favorite.setPointerCapture(e.pointerId);
        if(drag)drag('start',key,e.clientX,e.clientY);
      }
    }}
    onPointerMoveCapture={e=>{
      if(contacts.move(e))return;
      const p=gesture.current;
      if(!p||p.id!==e.pointerId)return;
      if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)clearTimeout(longHome.current);
      if(p.rail){
        const dx=e.clientX-p.x,dy=e.clientY-p.y;
        if(!p.axis&&Math.hypot(dx,dy)>11)p.axis=Math.abs(dx)>Math.abs(dy)*1.4?'across':'vertical';
        if(p.axis==='across'){
          swiped.current=true;recentTap.current=-Infinity;
          if(prefs.navCycle){
            p.rail.dataset.sliding='1';
            p.rail.style.setProperty('--offset',Math.max(-9,Math.min(9,dx*.14))+'px');
          }
          return;
        }
      }
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(p.pinTrack?.pan(dx,dy,Date.now()-p.time)){
        swiped.current=true;p.panning=true;return;
      }
      if(lift(e,p))return;
      if(p.pinTrack&&(p.reordering||Math.abs(dx)>Math.max(12,Math.abs(dy)))){
        swiped.current=true;p.reordering=true;
        const x=e.clientX,y=e.clientY;
        markPin(p,x,y,true);
        p.pinTrack.edge(x,y,resting=>markPin(p,x,y,resting));
      }
      if(p.y-e.clientY>=24&&p.y-e.clientY>Math.abs(p.x-e.clientX)){
        if(!p.pause||Math.hypot(e.clientX-p.pause.x,e.clientY-p.pause.y)>10||
           (p.strip&&(p.y-p.pause.y>=32)!==(p.y-e.clientY>=32))){
          p.pause={x:e.clientX,y:e.clientY,time:Date.now()};
          if(p.strip){
            clearTimeout(p.hintTimer);
            p.strip.dataset.stage='home';
            if(p.y-e.clientY>=32)p.hintTimer=setTimeout(()=>{
              if(gesture.current===p)p.strip.dataset.stage='recent';
            },320);
          }
        }
        swiped.current=true;
      }else if(p.strip&&p.pause){
        clearTimeout(p.hintTimer);p.pause=null;delete p.strip.dataset.stage;
      }
    }}
    onPointerUpCapture={e=>{
      if(contacts.finish(e,()=>{if(isBar)api.multiWindow?.('pick').catch(()=>{});})){
        swiped.current=true;stopDrag();return;
      }
      const p=gesture.current;
      if(!p||p.id!==e.pointerId)return;
      if(p.panning){stopDrag();return;}
      if(p.rail&&p.axis==='across'){
        const dx=e.clientX-p.x,dy=e.clientY-p.y;
        stopDrag();
        if(prefs.navCycle&&Math.abs(dx)>=44&&Math.abs(dx)>Math.abs(dy)*1.5&&Date.now()-p.time<1250)
          action(dx>0?'older':'newer');
        return;
      }
      if(isBar&&!p.managed&&!p.lifted&&!p.dest&&!swiped.current&&e.pointerType==='touch'&&
         e.clientY-p.y>=19&&e.clientY-p.y>Math.abs(e.clientX-p.x)*1.3&&
         !document.documentElement.matches('.onDesktop,.alwaysDock')){
        swiped.current=true;recentTap.current=-Infinity;
        stopDrag();api.dockGesture?.('hide');return;
      }
      if(lift(e,p,true))p.drag=false;
      if(p.reordering&&!p.lifted)markPin(p,e.clientX,e.clientY,true);
      if(p.managed&&p.drag&&!p.reordering&&!p.dest){
        p.drag('release',p.key);p.drag=false;
      }
      stopDrag();
      if(p.lifted)return;
      if(p.favorite&&!p.favorite.disabled&&!p.managed&&!swiped.current&&e.pointerType==='touch'&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<12){
        const w=dock.find(row=>row.appKey===p.key);
        if(w){swiped.current=true;openPin(w,p.favorite);}
        return;
      }
      // On the non-activating Windows dock the compatibility click can be
      // delayed or lost while the main window is coming to the foreground.
      if(isBar&&p.control&&e.pointerType==='touch'){
        const tap=!swiped.current&&p.control.isConnected&&!p.control.disabled&&
          Math.hypot(e.clientX-p.x,e.clientY-p.y)<16;
        swiped.current=true;
        if(tap){
          if(p.control.hasAttribute('data-gesture-handle')){reveal(true);restore()}
          else if(p.nav)press(p.nav,e,true);
          else if(p.control.dataset.dockTap==='shot')capture();
          else if(p.control.dataset.dockTap==='typing')api.externalKeys('toggle');
          else if(p.control.dataset.dockTap==='touchpad')api.dockGesture('touchpad');
          else action('apps');
          return;
        }
      }
      if(p.reordering){
        if(prefs.locked||!p.dest?.isConnected||!p.favorite.isConnected)return;
        if(p.combine&&document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-favorite]')===p.dest)
          api.dockFolder('combine',p.dest.dataset.favorite,p.key);
        else api.moveFavorite(p.favorite.dataset.favorite,p.dest.dataset.favorite);
        return;
      }
      if(p.y-e.clientY>=32&&p.y-e.clientY>Math.abs(p.x-e.clientX)){
        swiped.current=true;recentTap.current=-Infinity;
        const held=p.pause&&Math.hypot(e.clientX-p.pause.x,e.clientY-p.pause.y)<=10&&Date.now()-p.pause.time>=320;
        action(prefs.navSwipe&&p.nav?p.nav:held?'recent':'home');
      }
    }}
    onPointerCancel={e=>{contacts.cancel(e.pointerId);stopDrag();}}
    onLostPointerCapture={e=>{contacts.cancel(e.pointerId);if(e.pointerId===gesture.current?.id)stopDrag();}}
    onClickCapture={e=>{if(swiped.current&&e.detail!==0){e.preventDefault();e.stopPropagation();}swiped.current=false;}}>
    {reminder&&!feedback&&<button className="repeatHint" aria-live="polite" onClick={()=>action('notifications')}>
      <Bell size={18}/><span>{reminder.name}</span><b>{reminder.count}</b>
    </button>}
    {feedback&&<div className="captureHint" role="status">{feedback}</div>}
    <div className="shortcuts" data-home-apps={prefs.appsButton===false?'hide':undefined} role="group" aria-label="Избранное"
      style={{'--favorites':Math.max(1,dock.length),'--slots':dock.length+1,'--shrink':1-Math.max(0,dock.length-4)*.042}}
      onContextMenu={e=>{e.preventDefault();if(touchContext(e))return;clearTimeout(longHome.current);if(!swiped.current)manage(e.target.closest('[data-favorite]'));}}>
      <Key data-dock-tap="apps" title="Все приложения" onClick={()=>action('apps')}><span className="dots">{Array.from({length:9},(_,i)=><i key={i}/>)}</span></Key>
      {dock.map(w=><button key={w.id} className={combine===w.appKey?"mini combineHere":"mini"} data-favorite={w.appKey} aria-haspopup="menu" disabled={w.preview} data-preview={w.preview} data-running={w.running||undefined} data-active={w.active||undefined} title={w.windowTitle||w.name} aria-label={(w.members?'Открыть папку ':'Перейти в ')+w.name+(w.slotNumber?' · '+(w.windowTitle||'Окно '+w.slotNumber):'')}
        onClick={e=>openPin(w,e.currentTarget)}><Badge app={w}><Icon app={{...w,id:w.system||w.id}}/>{w.slotNumber&&<small aria-hidden="true" className="pinNumber">{w.slotNumber}</small>}</Badge></button>)}
    </div>
    {isBar&&remotePad&&api?.dockGesture&&<Key data-dock-tap="touchpad" kind="dockPad" hint={false} title="Сенсорная панель для другого дисплея" onClick={()=>api.dockGesture('touchpad')}><Touchpad size={23}/></Key>}
    {isBar&&api?.externalKeys&&<Key data-dock-tap="typing" kind="dockTyping" hint={false} title="Экранная клавиатура" onClick={()=>api.externalKeys('toggle')}><Keyboard size={23}/></Key>}
    <div className="navigation">
      <Key data-dock-tap="shot" hint={false} title="Снимок экрана" onClick={capture}><Scan size={21} strokeWidth={2.15}/></Key>
      {handle?<button type="button" data-gesture-handle="" aria-label="Показать кнопки навигации"
        onClick={()=>{reveal(true);restore()}}><i/></button>:navKeys(prefs.backFirst).map(name=><Key hint={false} key={name} data-nav={name} title={navNames[name]}
        onClick={e=>press(name,e)}><NavGlyph name={name}/></Key>)}
    </div>
  </nav>;
}
function TopPulls({open,clockArea,deviceArea}){
  const state=useRef(null);
  const down=e=>{
    if(e.button!==0)return;
    if(!state.current||e.isPrimary||!state.current.points.size){
      state.current={points:new Map(),at:performance.now(),done:false,group:false};
    }
    const s=state.current;
    const button=e.currentTarget;
    delete button.dataset.pulled;
    s.points.set(e.pointerId,{x:e.clientX,y:e.clientY,button});
    button.setPointerCapture?.(e.pointerId);
    if(s.points.size>=2){
      s.group=true;
      if(s.released!=null||s.points.size!==2||performance.now()-s.at>300)s.done=true;
      for(const p of s.points.values())p.button.dataset.pulled='1';
    }
  };
  const step=(e,end=false,cancel=false)=>{
    const s=state.current,p=s?.points.get(e.pointerId);
    if(!p)return;
    if(cancel||(s.released!=null&&performance.now()-s.released>160))s.done=true;
    const dy=e.clientY-p.y;
    p.down=dy>=30&&dy>Math.abs(e.clientX-p.x)*1.1;
    if(!s.done&&[...s.points.values()].every(f=>f.down)){
      s.done=true;
      p.button.dataset.pulled='1';
      open(s.group?'expanded':p.button.classList.contains('leftPull')?'notifications':'quick');
    }
    if(end){
      s.points.delete(e.pointerId);
      // Match TouchEdge when the first successful finger lifts a frame early.
      if(s.group&&!s.done&&p.down&&s.points.size===1)s.released=performance.now();
      else s.done=true;
    }
  };
  const pull=(left,content)=><button className={'cornerPull'+(left?' leftPull':'')} aria-label={left?'Уведомления':'Открыть быстрые настройки'}
    onPointerDown={down} onPointerMove={e=>step(e)}
    onPointerUp={e=>step(e,true)} onPointerCancel={e=>step(e,true,true)} onLostPointerCapture={e=>step(e,true,true)}
    onClick={e=>{if(!e.defaultPrevented&&(e.detail===0||!e.currentTarget.dataset.pulled&&(left||content)))open(left?'notifications':'quick');}}>{content}</button>;
  return <>{pull(true,clockArea)}{pull(false,deviceArea)}</>;
}
function Status({navigate,badges,icons,quiet,session}){
  const SessionIcon=session?.paused?SessionPause:session?.phase==='rest'?SessionCoffee:SessionTimer;
  const {now,state}=React.useContext(Live);
  return <div className="status">
    <TopPulls open={navigate} clockArea={<>{clock(now)}<span className="statusDay">{day(now)}</span><RecordingChip/><FileChip/>{quiet&&<CircleMinus size={14} aria-label="Не беспокоить в оболочке"/>}{session&&<SessionIcon size={14} aria-label={session.paused?'Пауза':session.phase==='rest'?'Перерыв':'Фокусировка'}/>}<StatusIcons items={badges} mode={icons}/></>}
      deviceArea={<><TunIndicator/>{state.wifi?<Wifi size={15}/>:<Monitor size={14}/>}<BatteryIndicator level={state.batteryPercent} charging={state.charging} ac={state.acConnected}/></>}/>
  </div>;
}
function ShadeGrip({close,switchPanel,expand}){
  const pull=useRef(null);
  return <div className="shadeGrip" aria-hidden="true" onPointerDown={e=>{
    pull.current=[e.clientX,e.clientY];e.currentTarget.setPointerCapture?.(e.pointerId);
  }} onPointerUp={e=>{
    if(!pull.current)return;
    const [x,y]=pull.current;pull.current=null;
    if(expand&&e.clientY-y>28&&e.clientY-y>Math.abs(e.clientX-x))expand();
    else if(y-e.clientY>28)close();
    else if(Math.abs(e.clientX-x)>54)switchPanel();
  }} onPointerCancel={()=>pull.current=null}><i/></div>;
}

function Panels({kind,switchPanel,settings,close,filter,fromSettings,onLaunched,...rest}){
  const [expanded,expand]=useState(kind==='expanded');
  const [paired,setPaired]=useState(joined);
  const [entry,enter]=useState(null);
  const together=paired&&!filter&&!fromSettings;
  const showQuick=together?expanded:kind==='quick'||kind==='expanded';
  const flip=()=>together?expand(!expanded):switchPanel();
  const mediaChoice=useRef('');
  const props={settings,close,mediaChoice,switchPanel:flip,...rest,onFinish:()=>{setPaired(joined());expand(false)}};
  if(showQuick||entry)return <Quick {...props} entry={entry} collapse={together?()=>{enter(null);expand(false)}:null}/>;
  const compact=together?<Quick {...props} compact enter={enter}/>:null;
  return <Notifications DropPreview={DropPreview} onLaunched={onLaunched||close} fromSettings={fromSettings} filter={filter} {...{settings,close,ShadeGrip,Key,clock,day,compact}} switchPanel={flip}/>;
}

let comfortActive=false;
const comfortSubscriptions=new Set();
const subscribeComfort=f=>{comfortSubscriptions.add(f);return ()=>comfortSubscriptions.delete(f)};
api?.onComfort?.(data=>{
  comfortActive=!!data?.active;
  for(const f of comfortSubscriptions)f();
});
function VpnIcon({size=24}){
  return <svg width={size} height={size} viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1.5 7 4.5 17 7.5 7M11 17V7h3a3 3 0 0 1 0 6h-3M20.5 17V7l6 10V7"/>
  </svg>;
}
function Quick({settings,close,mediaChoice,notify,theme,toggleTheme,switchPanel,collapse,compact=false,onFinish,enter,entry,accessEditor}){
  const {values,set,busy,change,pending}=useControls(settings,notify);
  const [detail,view]=useState(entry?.detail||''),[question,ask]=useState(entry?.question||null);
  const [mini]=useState(readCompact);
  const recording=useRecording();
  const nightOn=React.useSyncExternalStore(subscribeComfort,()=>comfortActive);
  const nightLock=useRef(false);
  const toggleWarmth=async()=>{
    if(nightLock.current)return;
    nightLock.current=true;
    try{
      const reply=await api.toggleComfort();
      if(!reply||reply.error)notify('Фильтр недоступен. Проверьте настройки комфорта для глаз.');
      else if(reply.manual)notify('До следующего изменения по расписанию');
    }catch{notify('Не удалось изменить теплоту экрана')}
    finally{nightLock.current=false}
  };
  const [showNames,expandGrid]=useState(false);
  const [gridRows,setGridRows]=useState(readRows);
  React.useLayoutEffect(()=>{
    if(compact&&detail)enter({detail,question});
  },[compact,detail,question,enter]);
  const [edited,edit]=useState(accessEditor?'buttons':false);
  const quiet=useQuiet();
  const coordinatedKeys=['hotspot','orientation','saver','airplane'];
  const quick=useQuickState(!compact||mini.keys.some(k=>coordinatedKeys.includes(k)),view,detail,ask);
  const [keyAuto,setKeyAuto]=useAutoKeys();
  const changingKeys=useRef(false);
  const {network,accessory,ssid}=useRadioStatus(values,!compact&&!detail&&!edited);
  const media=useMedia((!compact||mini.media)&&!edited&&(!detail||detail==='media'),(volume,mute)=>{
    if(!pending.current.volume&&!pending.current.mute)set(prev=>prev.volume===volume&&prev.mute===mute?prev:{...prev,volume,mute});
  },mediaChoice);
  const radioParent=useRef('');
  const returnDetail=()=>{
    ask(null);
    if(entry&&!radioParent.current){collapse();return}
    view(radioParent.current);radioParent.current='';
  };
  const desks=useDeskSwitch(api,!compact||mini.keys.includes('dex'),notify);
  const now=new Date();
  const shortcuts=[
    ['orientation','Ориентация экрана',RotateCwSquare],['saver','Энергосбережение',Leaf],['airplane','Режим полёта',Plane],
    ['quiet','Не беспокоить',CircleMinus],['hotspot','Точка доступа',Radio],['secondDisplay','Второй дисплей',ScreenShare],['mute','Без звука',VolumeX],['autoKeys','Экранная клавиатура',Keyboard],['gpd','GPD Tool',Gamepad2]
  ];
  const previousDefaults=[...shortcuts.map(t=>t[0]),'vpn','calc','storage','location','apps','updates','accessibility'];
  const defaults=previousDefaults.filter(key=>key!=='vpn');
  defaults.splice(3,0,'vpn');
  shortcuts.push(
    ['battery','Питание',Battery],['display','Экран',Sun],['network','Сеть',Network],
    ['focus','Фокусировка',CircleMinus],['storage','Память',HardDrive],['location','Местоположение',MapPin],
    ['devices','Устройства',MonitorSmartphone],desks.action.wireless?['dex','Беспроводной DeX',Cast]:['dex','DeX',DexIcon],['updates','Обновления',RefreshCw],['apps','Приложения',AppWindow],
    ['nightLight','Комфорт для глаз',SunMoon],['notifications','Уведомления',Bell],['colors','Цвета',Palette],['accessibility','Специальные возможности',Accessibility]
  );
  shortcuts.push(['mouse','Мышь',Mouse],['dark','Тёмная тема',Moon],['vpn','VPN',VpnIcon],
    ['calc','Калькулятор',Calculator],['soundMixer','Микшер',SlidersHorizontal],['typing','Ввод',Keyboard],['record','Запись экрана',Video]);
  if(accessEditor)shortcuts.unshift(...accessTools);
  else shortcuts.push(...accessTools);
  const [sections,setSections]=useState(panelSections);
  const arrange=ids=>{setSections(ids);localStorage.setItem('tablet.panelBlocks',JSON.stringify(ids))};
  const placement=key=>({order:sections.indexOf(key)});
  const [order,reorder]=useState(()=>{
    const keys=shortcuts.map(x=>x[0]);
    // Upgrade existing panels once. Respect a later removal in the editor.
    const saved=read('tablet.tools.compact',[]);
    const valid=[...new Set((Array.isArray(saved)?saved:[]).filter(k=>keys.includes(k)||appTile(k)))];
    const upgradeTun=!localStorage.getItem('tablet.tools.vpnFirstRow')||!localStorage.getItem('tablet.tools.vpnPanel');
    if(upgradeTun&&valid.length===previousDefaults.length&&valid.every((k,i)=>k===previousDefaults[i]))return defaults;
    if(valid.length&&!valid.includes('autoKeys')&&valid.length<16&&!localStorage.getItem('tablet.tools.hasKeyboard'))valid.push('autoKeys');
    if(valid.length&&!valid.includes('gpd')&&valid.length<16&&!localStorage.getItem('tablet.tools.hasGpd'))valid.push('gpd');
    // Fill the four rows only on migration. Keep custom order and subsequent removals.
    if(valid.length&&upgradeTun){
      const index=valid.indexOf('vpn');
      if(index<0||index>=readRows()*4){
        if(index>=0)valid.splice(index,1);
        // Prefer freeing a stock slot over displacing a pinned app.
        if(valid.length>=16){
          const last=valid.findLastIndex(key=>!appTile(key));
          valid.splice(last<0?15:last,1);
        }
        valid.splice(Math.min(3,valid.length),0,'vpn');
      }
    }
    if(!localStorage.getItem('tablet.tools.grid4'))return [...new Set([...valid,...defaults])].slice(0,16);
    return valid.length?valid.slice(0,16):defaults;
  });
  useEffect(()=>{
    if(!compact&&(!localStorage.getItem('tablet.tools.vpnPanel')||!localStorage.getItem('tablet.tools.vpnFirstRow'))){
      localStorage.setItem('tablet.tools.compact',JSON.stringify(order));
      localStorage.setItem('tablet.tools.vpnFirstRow','1');
      localStorage.setItem('tablet.tools.vpnPanel','1');
    }
    if(!compact&&!localStorage.getItem('tablet.tools.grid4')){
      localStorage.setItem('tablet.tools.grid4','1');
      localStorage.setItem('tablet.tools.compact',JSON.stringify(order));
      localStorage.setItem('tablet.tools.hasKeyboard','1');
      localStorage.setItem('tablet.tools.hasGpd','1');
    }
  },[compact,order]);
  const tun=useVpnStatus(!edited&&!detail&&(compact?mini.keys:order).includes('vpn'),notify);
  const access=useQuickAccess(edited||detail?[]:compact?mini.keys:order,notify);
  const tiles=useQuickApps(order,edited,compact,Icon);
  shortcuts.push(...tiles.buttons);
  const editBack=useRef();
  const finish=()=>{if(accessEditor)return close();setGridRows(readRows());edit(false);onFinish()};
  const [power,setPower]=useState(false);
  useEffect(()=>{
    if(detail==='quiet'||(!power&&!edited&&!detail&&!collapse&&!showNames))return;
    const back=e=>{
      if(e.defaultPrevented)return;
      e.preventDefault();
      if(power)setPower(false);
      else if(question)ask(null);
      else if(detail)returnDetail();
      else if(edited)(editBack.current||finish)();
      else if(showNames)expandGrid(false);
      else collapse?.();
    };
    window.addEventListener('shade-back',back);
    return ()=>window.removeEventListener('shade-back',back);
  });
  const swipe=usePanelSwipe({close:collapse||close,switchPanel,enabled:!edited&&!power&&!detail});
  const toggleRadio=key=>values[key]==null?settings(key):change(key,+!values[key]);
  const tool=async key=>{
    if(appTile(key)){
      const app=tiles.lookup.get(key);
      if(!app)return;
      if(await api.launchApp(app.id).catch(()=>false))close();
      else notify('Не удалось открыть '+app.name);
      return;
    }
    if(key==='nightLight')return toggleWarmth();
    if(access.has(key))return access.toggle(key);
    if(key==='vpn')return tun.toggle();
    if(key==='dex')return desks.action.wireless?settings('secondDisplay'):desks.open();
    if(key==='autoKeys'){
      if(changingKeys.current)return;
      changingKeys.current=true;
      try{
        const enabled=keyAuto??(await api.keyLayout())?.auto;
        if(typeof enabled!=='boolean')throw Error();
        const result=await api.keyLayout('auto',!enabled);
        if(result?.auto!==!enabled)throw Error();
        setKeyAuto(result.auto);
        notify(result.auto?'Клавиатура при касании включена':'Автопоказ клавиатуры выключен');
      }catch{notify('Не удалось изменить настройку клавиатуры')}
      finally{changingKeys.current=false}
      return;
    }
    if(key==='hotspot'&&api?.quickState)return quick.toggle();
    if(['orientation','saver','airplane'].includes(key)&&api?.quickState){
      await quick.switchSystem(key,settings,notify);
      if(key==='airplane')window.dispatchEvent(new Event('radio-state-refresh'));
      return;
    }
    if(key==='quiet'){
      if(!quiet.prefs.configured)return view('quiet');
      if(!quiet.toggle())notify('Не удалось сохранить настройку');
      return;
    }
    if(key==='dark')return toggleTheme(theme==='dark'?'light':'dark');
    if(key==='mute'){
      const muted=values.mute??(await api?.controls('read').catch(()=>null))?.mute;
      return muted==null?settings('sound'):change('mute',+!muted);
    }
    if(key==='gpd'){
      await close();
      await api.launchApp('quick:gpd').catch(()=>notify('Не удалось открыть GPD Tool'));
      return;
    }
    if(key==='calc'){if(await api.launchApp('calc').catch(()=>false))close();else notify('Не удалось открыть калькулятор');return;}
    settings(key);
  };
  const radioButton=(key,label,I)=><HoldButton key={key} className={'key'+(values[key]?' on':'')} title={label}
    aria-label={'Переключить '+label} disabled={busy[key]} aria-pressed={values[key]??undefined}
    touchRelease={compact} hold={()=>view(key)} click={()=>toggleRadio(key)}><I/></HoldButton>;
  const renderTile=(key,names=false)=>{
      const [,title,Symbol]=shortcuts.find(t=>t[0]===key);
      const I=compact&&key==='mute'&&!values.mute?Volume2:Symbol;
      const enabled=key==='record'?!!recording:access.has(key)?access.on(key):key==='nightLight'?nightOn:key==='vpn'?tun.on:key==='autoKeys'?keyAuto??undefined:key==='dex'?(desks.action.wireless?undefined:!!desks.active):key==='dark'?theme==='dark':key==='mute'?values.mute:key==='quiet'?quiet.active:quick.state?.[key]??undefined;
      const coordinated=coordinatedKeys.includes(key);
      const working=access.has(key)?access.pending===key:key==='vpn'?tun.busy:key==='hotspot'?quick.busy:key===quick.changing;
      const disabled=access.has(key)?!!access.pending:key==='vpn'?tun.busy:appTile(key)?!tiles.lookup.has(key):key==='dex'?desks.waiting:coordinated?quick.busy||!!quick.changing:busy[key];
      const options=()=>access.has(key)?settings('accessibility'):key==='vpn'?view('vpn'):key==='dark'?settings('darkSchedule'):key==='autoKeys'?settings('typing'):key==='quiet'?view('quiet'):(key==='dex'||key==='secondDisplay')?view('dex'):key==='hotspot'&&api?.quickState?view('hotspot'):appTile(key)||key==='calc'||key==='gpd'?tool(key):settings(key==='mute'?'sound':key);
      const tile=<HoldButton touchRelease={compact} key={key} title={title} aria-label={title} aria-pressed={enabled} data-tool={key}
        className={'key'+(enabled?' on':'')} aria-busy={working||undefined} disabled={disabled} click={()=>tool(key)}
        hold={options}>{key==='orientation'&&enabled===false?<RotationLock/>:<I/>}</HoldButton>;
      if(!names)return tile;
      return <div className="namedTile" key={key}>{tile}
        <button className="tileName" disabled={disabled} aria-label={title+' · подробнее'} onClick={options}>
          <span dir="auto">{{touchMarks:'Касания',stickyKeys:'Залипание',toggleTone:'Звук клавиш',saver:'Экономия энергии',location:'Геоданные',autoKeys:'Клавиатура',accessibility:'Спец. возможности'}[key]||title}</span>
        </button>
      </div>;
  };
  const range=([k,label,I,section])=>(
      <div key={k} className="slider" style={compact?undefined:placement(k)}>
        <Key title={label+' — параметры'} onClick={()=>settings(section)}><I size={21}/></Key>
        {values[k]==null?<button onClick={()=>settings(section)}>{label}</button>:
          k==='volume'?<VolumeSlider label={label} value={values[k]} change={change}/>:
          <><input type="range" aria-label={label} min={1} max={100} value={values[k]} style={{'--p':values[k]+'%'}} onChange={e=>change(k,+e.target.value,125)}/><span>{values[k]}%</span></>}
        {k==='volume'?<Key title="Отключить или включить звук" disabled={busy.mute} aria-pressed={values.mute} onClick={()=>tool('mute')}>{values.mute?<VolumeX/>:<Volume2/>}</Key>:<HoldButton title="Комфорт для глаз" className={'key comfortKey'+(nightOn?' on':'')} aria-label="Комфорт для глаз" aria-pressed={nightOn} click={toggleWarmth} hold={()=>settings('nightLight')} touchRelease={compact}><SunMoon/></HoldButton>}
      </div>);
  const brightness=['brightness','Яркость',Sun,'display'];
  if(compact)return <div className="miniPanel">
    <div className="quickCompact" role="group" aria-label="Быстрые кнопки">
      {mini.keys.map(k=>k==='wifi'?radioButton(k,'Wi-Fi',Wifi):k==='bluetooth'?radioButton(k,'Bluetooth',Bluetooth):renderTile(k))}
      <Key title="Раскрыть панель" onClick={switchPanel}><ChevronDown/></Key>
    </div>
    {mini.brightness&&range(brightness)}
    {mini.media&&media.player&&<MediaStrip media={media} compact open={()=>view('media')}/>}
    {mini.media&&<div className="miniMedia">
      <button onClick={()=>settings('devices')}><MonitorSmartphone/>Устройства</button>
      <button onClick={()=>view('media')}><Headphones/>Вывод звука</button>
    </div>}
  </div>;
  if(edited||detail)return <section className="quick glass quickSub" role="dialog" key={detail} aria-label={edited?'Настройка панели':detail==='quiet'?'Не беспокоить':detail==='hotspot'?'Точка доступа':detail==='dexCorner'?'Всплывающее окно':detail==='dexAction'?'Действие кнопки DeX':detail==='dex'?'DeX':detail==='media'?'Вывод звука':'Подключения'}>
    {edited?<PanelEditor backRef={editBack} tools={shortcuts} apps={tiles.apps} Icon={Icon} {...{order,defaults,sections,arrange}} save={reorder} finish={finish} {...{theme,values}} direct={edited==='buttons'}/>:
       detail==='vpn'?<VpnPage back={returnDetail} {...{question,ask,settings,close}}/>:
       detail==='quiet'?<QuietPage quiet={quiet} back={returnDetail} settings={settings}/>:
       detail==='hotspot'?<Hotspot control={quick} back={returnDetail} {...{question,ask,settings}}/>:
       detail==='dex'?<DeskSwitch state={desks} back={returnDetail} settings={settings}
         corner={()=>{radioParent.current='dex';view('dexCorner')}} options={()=>{radioParent.current='dex';view('dexAction')}}/>:
       detail==='dexCorner'?<CornerPage compact back={returnDetail}/>:
       detail==='dexAction'?<DeskActionPage action={desks.action} back={returnDetail} inPanel={order.includes('dex')}
         editor={()=>{radioParent.current='';view('');edit('buttons')}}/>:
       detail==='media'?<MediaPage {...{media,values,busy,change,settings}} back={returnDetail}
         bluetooth={()=>{radioParent.current='media';view('bluetooth')}}/>:
       <RadioPage kind={detail} details={()=>settings(detail,'radio-details')} {...{values,busy,change,settings,question,ask}} back={returnDetail} onConnected={ssid}/>}
  </section>;
  return <section {...swipe} className="quick glass" role="dialog" aria-label="Быстрые настройки">
    <ShadeGrip close={collapse||close} switchPanel={switchPanel}/>
    <header><div className="quickTime"><strong>{clock(now)}</strong><span>{day(now)}</span></div><div className="grow"/>
      <Key title="Порядок кнопок" aria-pressed={edited} onClick={()=>edit(true)}>{edited?<Check/>:<Pencil/>}</Key>
      <button className="exitWindows" aria-label="Выйти в Windows" title="Вернуться на рабочий стол Windows" onClick={()=>api?.exit()}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z"/></svg>
      </button>
      <Key title="Меню питания" kind="powerOff" aria-expanded={power} onClick={()=>setPower(!power)}><Power/></Key>
      <Key title="Открыть параметры" onClick={()=>settings('system')}><Settings/></Key>
      <Key title="Закрыть панель" onClick={close}><X/></Key>
    </header>
    {power&&<div className="powerLayer" onClick={()=>setPower(false)}>
      <div role="menu" aria-label="Питание" className="powerList">
        {[['signout','Выход',LogOut],['restart','Перезагрузка',RefreshCw],['sleep','Спящий режим',Moon],['shutdown','Выключение',Power]].map(([key,name,Glyph])=>
          <button key={key} role="menuitem" onClick={async()=>{
            try{await api.shutdown(key);}catch{notify('Не удалось выполнить команду');}
          }}><Glyph/>{name}</button>)}
        <button onClick={()=>setPower(false)}>Отмена</button>
      </div>
    </div>}
    <div className="quickSections">
    <div className="radios" style={placement('radios')}>
      {[['wifi','Wi-Fi',Wifi],['bluetooth','Bluetooth',Bluetooth]].map(([key,label,I])=>
        <div key={key} className={values[key]?'on':''}>
          {radioButton(key,label,I)}
          <HoldButton className="radioName" aria-label={label+' · подключения'} click={()=>view(key)} hold={()=>settings(key,'radio-details')}>
            <strong>{label}</strong>
            <span dir="auto">{values[key]==null?'Параметры':values[key]?(key==='wifi'?network:accessory)||'Включено':'Выключено'}</span>
          </HoldButton>
        </div>)}
    </div>
    <div className="themePicker" style={placement('theme')} role="group" aria-label="Тема лаунчера и Windows">
      <button aria-pressed={theme==='light'} onClick={()=>toggleTheme('light')}><Sun/>Светлая</button>
      <HoldButton aria-pressed={theme==='dark'} click={()=>toggleTheme('dark')} hold={()=>settings('darkSchedule')}><Moon/>Тёмная</HoldButton>
    </div>
    <QuickGrid style={placement('tiles')} open={showNames} change={expandGrid} rows={gridRows}
      order={order.filter(key=>!appTile(key)||tiles.lookup.has(key)||!tiles.apps)} renderTile={renderTile}/>
    {[brightness,['volume','Громкость',values.mute?VolumeX:Volume2,'sound']].map(range)}
    <MediaStrip media={media} open={()=>view('media')} style={placement('media')}/>
    <div className="links" style={placement('links')}>
      <button onClick={()=>settings('soundMixer')}><SlidersHorizontal/>Микшер</button>
      <button onClick={switchPanel}><Bell/>Уведомления</button>
      <button onClick={()=>settings('display')}><Cast/>Дисплей</button>
      <button onClick={()=>settings('devices')}><MonitorSmartphone/>Устройства</button>
    </div>
    </div>
  </section>;
}

function DockMenu({item,tip}){
  const [hidden]=useHiddenApps();
  item=dockVisible(item,hidden)||{...item,children:[]};
  const send=command=>api.favoriteAction(item.appKey,command);
  const {locked}=useAppearance(false).prefs;
  const choices=item.choices||[];
  return <div className="dockPopover dockSingleMenu" role="menu" aria-label={item.name} style={{'--tip':tip+'px'}}
    onContextMenu={e=>e.preventDefault()}>
    <header><Icon app={{...item,id:item.system||item.id}}/><strong>{item.name}</strong>
      {item.hasDetails&&<button className="pinInfo" role="menuitem" aria-label="О приложении" onClick={()=>send('details')}><Info/></button>}
    </header>
    <AppActions app={item}/>
    <WindowChoices info={item} {...{choices,send,locked}}/>
    {item.members&&<button role="menuitem" onClick={()=>api.dockFolder('design',item.appKey)}><Settings/>Настройки папки</button>}
    {item.canSplit&&<button role="menuitem" onClick={()=>api.dockFolder('split',item.appKey)}><CircleMinus/>Расформировать папку</button>}
    {item.running&&!choices.length&&<button role="menuitem" onClick={()=>send('close')}><X/>Закрыть приложение</button>}
    <button role="menuitem" onClick={()=>send('unpin')}><PinOff/>Убрать из избранного</button>
    {item.removable&&<button role="menuitem" onClick={()=>send('uninstall')}><Trash2/>{item.desktopFile?'Удалить файл':'Удалить приложение'}</button>}
  </div>;
}
function DropPreview({drop}){
  const {zone,x,y,item,splitAxis}=drop;
  const third=splitAxis&&zone!=='popup'&&zone!=='cancel';
  const parallel=third&&splitAxis===(zone==='left'||zone==='right'?'x':'y');
  return <div className="dropPreview" style={drop.height?{height:drop.height}:undefined} data-zone={zone} data-window-drag={drop.windowDrag||undefined} data-third={third?(parallel?'row':'stack'):undefined}>
    {zone!=='cancel'&&<div className="dropPane">
      <span>{drop.label||(zone==='popup'?'Открыть во всплывающем окне':third?'Добавить третье окно':'Разделить экран')}</span>
    </div>}
    <div className="dropGhost" style={zone==='workspace'?undefined:{left:'clamp(36px,'+x+'px,100% - 36px)',top:Math.max(82,y)}}>
      {drop.group?<div className="dropGroup">{drop.group.map((app,i)=><Icon key={i} app={app}/>)}</div>:item&&<Icon app={item}/>}
    </div>
    <div className="dropCancel" style={{width:cancelWidth-12,height:cancelHeight-8}}><X size={17}/>Отмена</div>
  </div>;
}
function GlobalShade(){
  const [drop,setDrop]=useState(null);
  const [popup,setPopup]=useState(null);
  const [accessEditor,setAccessEditor]=useState(false);
  const [open,setOpen]=useState(false);
  const [theme,toggleTheme]=useTheme(text=>notify(text));
  const [toast,setToast]=useState('');
  const timer=useRef();
  const notify=React.useCallback(message=>{
    clearTimeout(timer.current);
    setToast(message);
    if(message)timer.current=setTimeout(()=>setToast(''),feedbackDelay(3000));
  },[]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const close=()=>api.shade(false);
  useEffect(()=>{
    const back=()=>{if(!dismissKeys()&&window.dispatchEvent(new Event('shade-back',{cancelable:true})))close()};
    document.title='DeX • Быстрые настройки';
    document.documentElement.classList.add('shadeMode');
    const off=api.listen(data=>{
      if(data&&Object.hasOwn(data,'dropPreview')){
        const next=data.dropPreview;
        setDrop(last=>next&&({...next,item:next.item||last?.item}));return;
      }
      if(data?.shadeBack){back();return;}
      if(typeof data?.shade==='boolean'){setOpen(data.shade?(data.kind||'quick'):false);notify('');
        setAccessEditor(data.shade&&data.kind==='expanded'&&!!data.item?.accessEditor);
        setPopup(data.shade&&data.kind==='favorite'?data:null);
        document.title=data.kind==='edge'?'DeX • Панель Edge':data.kind==='favorite'&&data.item?'DeX • '+data.item.name:data.kind==='notifications'?'DeX • Уведомления':'DeX • Быстрые настройки';}
    });
    const key=e=>{if(e.key==='Escape')back();};
    window.addEventListener('keydown',key);
    return ()=>{off();window.removeEventListener('keydown',key);};
  },[]);
  const settings=async (key,source)=>{
    await close();
    try{if(await api.openSettings(key,source)===false)notify('Не удалось открыть параметры');}catch{notify('Не удалось открыть параметры');}
  };
  if(drop)return <DropPreview drop={drop}/>;
  if(open==='edge')return <EdgeApps {...{Icon,DropPreview,close}}/>;
  if(popup?.item.browse)return <DockFolder key={popup.item.appKey} item={popup.item} {...{Icon,Tile,close,DropPreview}}/>;
  if(popup)return <DockMenu key={popup.item.appKey} {...popup}/>;
  if(!open)return <TopPulls open={kind=>api.shade(kind==='quick'?true:kind)}/>;
  return <div className="shadeBody" onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <Panels key={open} kind={open} accessEditor={accessEditor} {...{settings,close,notify,theme,toggleTheme}} switchPanel={()=>api.shade(open==='notifications'?true:'notifications')}/>

    {toast&&<output>{toast}</output>}
  </div>;
}
export default function App(){
  React.useSyncExternalStore(subscribeClock,is24);
  return location.hash==='#shade'?<GlobalShade/>:<Launcher/>;
}
function Launcher(){
  const locale=useLocale();
  const [navigation,setNavigation]=useState(null),[barOnDesktop,setBarOnDesktop]=useState(false);
  const [apps,setApps]=useState([]),[panel,setPanel]=useState(''),[query,setQuery]=useState('');
  const pull=useHomePull(panel);
  const visiblePanel=pull.visible;
  const [menu,setMenu]=useState(null),[toast,setToast]=useState('');
  const [only,setOnly]=useState(()=>localStorage.getItem(modeKey)==='1');
  const storage=name=>screenKey(only,name);
  const uninstalled=useRef(new Set());
  const [pages,setPages]=useState(()=>initialPages(only));
  const [page,setPage]=useState(()=>{
    const n=Number(localStorage.getItem(storage('home')));
    return Number.isInteger(n)&&n>=0&&n<pages.length?n:0;
  }),[drawer,setDrawer]=useState(0);
  const [homeIndex,setHome]=useState(page);
  const slots=useRef([]),[combineDock,combineWith]=useState(null);
  const [remotePad,setRemotePad]=useState(false);
  const [dock,setDock]=useState([]),[dockPreview,setDockPreview]=useState(null),[badges,setBadges]=useState([]);
  const noticePrefs=useNoticePrefs(),quiet=useQuiet();
  const [noticeFilter,filterNotices]=useState(null);
  React.useLayoutEffect(()=>{document.documentElement.dataset.badges=noticePrefs.badges},[noticePrefs.badges]);
  const totals=React.useMemo(()=>{
    const map=new Map();
    for(const n of badges)if(n.appKey&&visibleDuringQuiet(quiet,'badges',n))map.set(n.appKey,(map.get(n.appKey)||0)+n.count);
    return map;
  },[badges,quiet.active,quiet.prefs,quiet.focus]);
  const counts=React.useMemo(()=>{
    if(noticePrefs.badges==='off')return new Map();
    const visible=new Map(totals);
    for(const key of noticePrefs.hidden)visible.delete(key);
    return visible;
  },[totals,noticePrefs]);
  const tools=useDrawerTools();
  const [hiddenApps,saveHidden]=useHiddenApps();
  const [reminder,remind]=useState(null);
  const repeatConfig=isBar?'':JSON.stringify({...repeatOptions(noticePrefs.repeat,quiet,hiddenApps),floating:noticePrefs.floating});
  useEffect(()=>{
    if(!isBar)api?.noticeRepeat?.(JSON.parse(repeatConfig)).catch(()=>{});
  },[repeatConfig]);
  const [drawerGroups,updateGroups]=useState(()=>read('tablet.drawerFolders',[]).filter(isGroup));
  const [opened,showFolder]=useState(null);
  const folderPager=useRef(null);
  const saveGroups=groups=>{localStorage.setItem('tablet.drawerFolders',JSON.stringify(groups));updateGroups(groups);};
  const [moving,setMoving]=useState(null),start=useRef(),input=useRef(),block=useRef(false),hold=useRef(),wheel=useRef(null);
  const appearance=useAppearance(!isBar);
  const live=useDeviceTime(!isBar);
  const [selection,select]=useState([]),[stackTarget,setStack]=useState(null);
  const {locked,autoAdd,labels}=appearance.prefs;
  const [area,setArea]=useState('');
  const [theme,toggleTheme]=useTheme(setToast);
  const {orientation,homeCols,homeRows,drawerCols,drawerRows}=appearance.prefs;
  const [visibleRows,fitRows]=useState(0);
  React.useLayoutEffect(()=>{
    if(panel!=='apps'||tools.style.alpha||typeof ResizeObserver==='undefined')return;
    const viewport=document.querySelector('.catalog .appPages');
    if(!viewport)return;
    const update=()=>fitRows(document.documentElement.dataset.touchKeys==='fixed'?Math.max(1,Math.floor(viewport.clientHeight/72)):0);
    const observer=new ResizeObserver(update);
    observer.observe(viewport);update();
    return ()=>observer.disconnect();
  },[panel,query,tools.style.alpha]);
  const appRows=Math.min(drawerRows,visibleRows||drawerRows);
  const capacity=homeCols*homeRows,limit=drawerCols*appRows;
  const empty=()=>blank(capacity);
  const home=pages[page]||pages[0];
  const files=useFileTiles(!isBar,addFiles,pinFromFiles);
  const lookup=React.useMemo(()=>{
    const items=new Map();
    for(const a of apps){items.set(a.id,a);if(!items.has(a.name))items.set(a.name,a);}
    for(const app of apps)for(const id of app.aliases||[])if(!items.has(id))items.set(id,app);
    for(const tile of actionTiles(apps))items.set(tile.id,tile);
    for(const link of files.links){
      const id=fileSlot(link);
      items.set(id,{id,name:link.name,homeFile:link.type});
    }
    for(const p of pages)for(const slot of p){
      for(const key of isGroup(slot)?slot.members:[slot]){
        if(typeof key==='string'&&key.startsWith('pair:')){
          const tile=pairTile(key,items);if(tile)items.set(key,tile);
        }
      }
    }
    return items;
  },[apps,pages,files.links]);
  const shown=a=>a&&!concealed(hiddenApps,a.id);
  const finder=useFinder(text=>setToast(text));
  const searchable=a=>shown(a)&&!concealed(finder.excluded,a.id);
  const resolve=(k,include=shown)=>{
    if(!isGroup(k)){
      const a=lookup.get(k);
      return shown(a)?a:null;
    }
    const children=k.members.map(id=>lookup.get(id)).filter(include);
    return children.length?{...k,children}:null;
  };
  const folder=resolve(opened?.drawer?drawerGroups.find(g=>g.id===opened.id):opened&&home.find(g=>g?.id===opened.id),opened?.drawer&&normal(query)?searchable:shown);
  const id=k=>resolve(k)?.id||k;
  const sorted=React.useMemo(()=>apps.filter(shown).sort((a,b)=>a.name.localeCompare(b.name,'ru')),[apps,hiddenApps]);
  const filtered=React.useMemo(()=>{
    const needle=normal(query);
    if(only)return needle?sorted.filter(a=>searchable(a)&&normal(a.name).includes(needle)):[];
    if(needle){
      const hits=[...drawerGroups.map(k=>resolve(k,searchable)).filter(Boolean),...sorted.filter(searchable)].filter(a=>normal(a.name).includes(needle));
      return tools.style.alpha?sortDrawer(hits,tools.style):hits;
    }
    if(!drawerGroups.length)return sortDrawer(sorted,tools.style);
    const groups=new Map(drawerGroups.flatMap(g=>g.members.map(key=>[key,g])));
    const seen=new Set(),items=[];
    for(const app of sorted){
      const group=groups.get(app.id);
      if(!group)items.push(app);
      else if(!seen.has(group.id)){items.push(resolve(group));seen.add(group.id);}
    }
    return sortDrawer(items,tools.style);
  },[query,sorted,drawerGroups,tools.style,only,finder.excluded]);
  const [searching,focusSearch]=useState(false);
  const finderMenu=menuName=>{dismissKeys();input.current?.blur();tools.show(menuName)};
  const windows=useWindowMatches(api,!isBar&&panel==='apps'&&!tools.menu&&finder.windows,query,sorted,finder.excluded);
  const allowFiles=panel==='apps'&&finder.homeFiles&&searchable(lookup.get('files'));
  const matches=React.useMemo(()=>[...(finder.settings?matchSettings(query,translate):[]),
    ...(allowFiles?fileMatches(query,pages,page,lookup):[]),...windows],
    [query,finder.settings,windows,allowFiles,pages,page,lookup,locale]);
  const activateResult=async w=>{
    dismissKeys();
    if(w.split?.ids?.includes(w.id)){
      if(await api.windowMode('resume-split',w.split.ids,null,w.id).catch(()=>false)){close();return}
    }
    await switchTo(w.id);
  };
  const pinned=dock.map(w=>w.appKey);
  const pinnedApps=dock.map(w=>w.baseKey||w.appKey);
  const menuPin=menu?.app&&pinned.find(id=>pinBase(id)===menu.app.id);
  const suggestions=finder.suggest&&(searching||only)&&!query&&!tools.selection?
    [...new Set([...dock.filter(w=>w.active||w.running).map(w=>w.baseKey||w.appKey),...pinnedApps,...(only?sorted.map(a=>a.id):[])])].map(key=>lookup.get(key)).filter(searchable).slice(0,5):[];
  const pinFolder=async (group,before=null)=>{
    setMenu(null);
    if(includesFile(group)){notify('В избранное можно добавить папку с приложениями');return;}
    if(pinned.length>=10){notify('В избранном заняты все 10 мест');return;}
    if(!await api.dockFolder('pin',null,{name:group.name,color:group.color,members:group.members,before}))notify('Не удалось добавить папку');
  };
  const pin=async (ids,copy)=>{
    if(ids.some(includesFile)){notify('Ярлыки файлов доступны на главном экране');return;}
    if(ids.length>10){notify('В избранном может быть до 10 приложений');return;}
    if(!await api.setFavorites(ids,copy))notify('Не удалось сохранить избранное');
  };
  const alpha=useRef(null);
  const vertical=panel==='apps'&&tools.style.alpha&&!only;
  const count=vertical?1:Math.ceil(filtered.length/limit);
  useEffect(()=>{if(drawer>=count&&drawer>0)setDrawer(Math.max(0,count-1));},[drawer,count]);
  const nextFocus=useRef(null);
  React.useLayoutEffect(()=>{
    const request=nextFocus.current;
    if(!request)return;
    nextFocus.current=null;
    if(menu||folder||panel!==request.panel||!document.hasFocus())return;
    const items=shortcutGrid(false,panel==='apps');
    focusShortcut(items[Math.min(request.index,items.length-1)]);
  },[page,drawer,pages,panel,menu,folder]);
  const [moveFrom,setMoveFrom]=useState(null);
  const [splitBinding,bindSplit]=useState(null);
  const [splitApp,setSplitApp]=useState('');
  const returnToShortcut=useRef(null);
  const splitShortcut=side=>{
    dismissKeys();input.current?.blur();
    returnToShortcut.current={panel,folder:opened,drawer,query};
    setToast('');showFolder(null);setMenu(null);
    setSplitFrom('');setSplitApp(menu.app.id);setSplitSide(side);setPanel('recent');
  };
  const cancelShortcutSplit=()=>{
    const source=returnToShortcut.current;
    if(!source)return close();
    returnToShortcut.current=null;
    setSplitApp('');setSplitSide(null);setPanel(source.panel);
    showFolder(source.folder);setQuery(source.query);setDrawer(source.drawer);
  };
  const [splitFrom,setSplitFrom]=useState(''),[splitSide,setSplitSide]=useState(null);
  const origin=useRef(''),finderReturn=useRef('');
  const close=()=>{returnToShortcut.current=null;origin.current='';finderReturn.current='';focusSearch(false);setMoveFrom(null);setSplitFrom('');setSplitApp('');bindSplit(null);tools.stop();select([]);setStack(null);filterNotices(null);showFolder(null);setArea('');setMenu(null);setPanel('');setMoving(null);setQuery('');setDrawer(0);};
  const notify=text=>setToast(text);
  const [workspace,setWorkspace]=useState(0);
  const [visited,rememberApp]=useState([]);
  const finishPreference=()=>{
    const resume=!!origin.current,restore=finderReturn.current;
    close();
    if(restore){setPanel('apps');setQuery(restore);return}
    if(resume)api.preferences('return');
  };
  const navigate=cmd=>{
    if(cmd==='back'&&dismissKeys())return;
    if(typeof cmd==='string'||cmd?.preference||cmd?.captionMove){
      pull.reset();
      if(start.current?.pull){start.current=null;fingers.current.clear();pinch.current=0;}
    }
    if(!isBar&&cmd?.preference){
      close();
      const key=origin.current=cmd.preference;
      if(['nav','multi','hidden','home','drawer','folder','homeMode'].includes(key)){setPanel('desktopSettings');setArea(key)}
      else if(key==='palette'){setPanel('appearance');setArea(key)}
      else if(noticeEntry(key))setPanel('notifications');
      else setPanel(key);
      return;
    }
    if(!isBar&&Number.isSafeInteger(cmd?.captionMove?.ticket)&&[1,2,3,4].includes(cmd.captionMove.from)){
      close();setToast('');setMoveFrom(cmd.captionMove);setPanel('recent');return;
    }
    if(!isBar&&typeof cmd?.splitApp==='string'&&['left','right','top','bottom'].includes(cmd.splitSide)){
      close();setToast('');setSplitApp(cmd.splitApp);setSplitSide(cmd.splitSide);setPanel('recent');return;
    }
    if(!isBar&&typeof cmd?.splitFrom==='string'&&/^\d+-\d+$/.test(cmd.splitFrom)){
      close();setToast('');setSplitFrom(cmd.splitFrom);bindSplit(cmd.splitBinding||null);setSplitSide(cmd.splitSide||null);setPanel('recent');return;
    }
    if(cmd?.savePair){
      let result;
      try{
        result=addPair(pages,homeIndex,cmd.savePair,locked);
        if(result.pages){
          localStorage.setItem(storage('pages'),JSON.stringify(result.pages));setPages(result.pages);
        }
      }catch{result={error:'write'};}
      api.pairSaved(cmd.ticket,result.error||'saved',result.page);
      return;
    }
    if(typeof cmd==='object')return;
    if(start.current?.drag){cancelDrag();if(cmd==='back')return;}
    setToast('');
    if(cmd==='back'&&panel==='edit'&&!window.dispatchEvent(new Event('edition-back',{cancelable:true})))return;
    if(cmd==='back'&&panel==='recent'&&!window.dispatchEvent(new Event('recent-back',{cancelable:true})))return;
    if(cmd==='back'&&['notifications','quick','expanded'].includes(panel)&&!window.dispatchEvent(new Event('shade-back',{cancelable:true})))return;
    if(cmd==='back'&&menu?.info&&!window.dispatchEvent(new Event('shortcut-info-back',{cancelable:true})))return;
    if(cmd==='back'&&menu){setMenu(menu.placement?{...menu,placement:false}:null);return;}
    if(cmd==='back'&&folder){
      if(opened?.picked){showFolder({...opened,picked:null});return;}
      const child=document.querySelector('.folderCover [data-cancel-design],.folderCover .picker [aria-label="Отмена"],.folderCover .folderView header [aria-expanded="true"]');
      if(child)child.click();else showFolder(null);
      return;
    }
    if(cmd==='back'&&panel==='apps'&&tools.back())return;
    if(cmd==='back'&&panel==='widgets'){
      if(stackTarget?.edit){setPanel('stack');return;}
      setPanel(stackTarget?'':'edit');setStack(null);return;
    }
    if(cmd==='back'&&origin.current&&(
      (panel==='desktopSettings'&&origin.current===(area||panel))||
      (panel==='appearance'&&(!area||origin.current==='palette'))||panel==='notifications'
    )){finishPreference();return;}
    if(cmd==='back'&&panel==='desktopSettings'){if(area==='multiCorner')setArea('multi');else if(area==='drawerHidden')returnFromHidden();else if(area)setArea('');else setPanel('edit');return;}
    if(cmd==='back'&&panel==='appearance'){if(area?.peek)setArea({...area,peek:false});else if(area?.photo?.systemId)setArea('windows');else if(area)setArea('');else setPanel('edit');return;}
    if(cmd==='back'&&(query||searching)){input.current?.blur();focusSearch(false);setQuery('');setDrawer(0);return;}
    if(cmd==='home')setPage(homeIndex);
    close();
    if(['home','back'].includes(cmd))return;
    const next=cmd==='search'?'apps':cmd;
    if(panel!==next||cmd==='search')setPanel(next);
    if(cmd==='search'||only&&cmd==='apps'&&panel!=='apps')requestAnimationFrame(()=>input.current?.focus());
  };
  const action=cmd=>isBar?api.action(cmd):navigate(cmd);
  useEffect(()=>{
    const matchDisplay=()=>document.documentElement.style.setProperty('--monitorHeight',window.screen.height+'px');
    if(isBar){
      document.title='DeX • Панель';document.documentElement.classList.add('edgeMode');
      matchDisplay();window.addEventListener('resize',matchDisplay);
    }
    let live=true,catalogReceived=false;
    // The subscription can deliver a newer scan before the initial IPC returns.
    if(!isBar)api?.getApps().then(items=>{
      if(live&&!catalogReceived&&Array.isArray(items))setApps(items);
    }).catch(()=>{if(live&&!catalogReceived)notify('Не удалось загрузить список приложений');});
    const unsubscribe=api?.listen(data=>{
      if(typeof data?.navigation?.gestures==='boolean')setNavigation(data.navigation);
      if(isBar&&data&&Object.hasOwn(data,'reminder'))remind(data.reminder);
      if(isBar&&typeof data?.notice==='string')setToast(data.notice);
      if(!isBar&&Number.isSafeInteger(data?.deskPull)){
        const ids=savedDesks(),last=Number(localStorage.getItem('tablet.lastDesk'));
        const preferred=ids.includes(last)?last:(ids[0]||1);
        api.workspace('header',preferred,data.deskPull).then(id=>{
          if(!live||!Number.isInteger(id)||id<1||id>4)return;
          const saved=savedDesks();
          if(!saved.includes(id))localStorage.setItem('tablet.desks',JSON.stringify([...saved,id].sort()));
          rememberDesk(id);
        }).catch(()=>{});
      }
      if(Number.isInteger(data?.workspace)){setWorkspace(data.workspace);rememberDesk(data.workspace);}
      if(data?.foregroundApp&&!isBar&&localStorage.getItem('tablet.recent.suggest')==='1'){
        const key=data.foregroundApp;
        // Count switches only, without storing titles, paths or timestamps.
        rememberApp(prev=>prev[0]===key?prev:[key,...prev.slice(0,95)]);
      }
      if(data?.typography&&!isBar)appearance.changeType(data.typography);
      if(data?.dock)setDock(data.dock);
      if(data?.dockBounds&&!isBar)slots.current=data.dockBounds;
      if(isBar&&data&&Object.hasOwn(data,'dockCombine'))combineWith(data.dockCombine);
      if(isBar&&data&&Object.hasOwn(data,'dockPreview'))setDockPreview(data.dockPreview);
      if(data?.badges)setBadges(data.badges);
      if(Array.isArray(data?.catalog)){
        catalogReceived=true;
        if(!isBar)for(const key of data.removedApps||[])uninstalled.current.add(key);
        setApps(data.catalog);
      }
      if(isBar&&typeof data?.remotePad==='boolean')setRemotePad(data.remotePad);
      if(isBar&&data?.taskbar){
        document.documentElement.classList.toggle('hideDockApps',!data.taskbar.apps);
        document.documentElement.classList.toggle('alwaysDock',!data.taskbar.auto);
      }
      if(isBar&&typeof data?.onDesktop==='boolean'){
        document.documentElement.classList.toggle('onDesktop',data.onDesktop);setBarOnDesktop(data.onDesktop);
      }
    });
    api?.refreshDock?.();
    return ()=>{live=false;unsubscribe?.();window.removeEventListener('resize',matchDisplay);};
  },[]);
  useEffect(()=>{
    if(isBar||!apps.length)return;
    const known=new Set(read(storage('known'),[]));
    const removed=uninstalled.current;
    const aliases=new Map(apps.flatMap(a=>(a.aliases||[]).map(old=>[old,a.id])));
    let current=canonicalPages(pages,aliases);
    if(aliases.size){
      for(const [old,id] of aliases)if(known.has(old))known.add(id);
      const groups=canonicalPages([drawerGroups],aliases)[0].filter(isGroup);
      if(JSON.stringify(groups)!==JSON.stringify(drawerGroups))saveGroups(groups);
    }
    if(removed.size){
      uninstalled.current=new Set();
      for(const app of apps)removed.delete(app.id);
      if(removed.size){
        current=prunePages(current,removed);
        for(const id of removed)known.delete(id);
        // Both home layouts are independent. Preserve the inactive layout's grid.
        const other=name=>screenKey(!only,name);
        const inactive=read(other('pages'),[]);
        if(inactive.length&&inactive.every(Array.isArray))
          localStorage.setItem(other('pages'),JSON.stringify(prunePages(inactive,removed)));
        const previous=read(other('known'),[]);
        if(previous.length)localStorage.setItem(other('known'),JSON.stringify(previous.filter(id=>!removed.has(id))));
        saveGroups(drawerGroups.map(group=>pruneFolder(group,removed)).filter(isGroup));
        if(removedTile(removed,menu?.app?.id)||isGroup(menu?.app))setMenu(null);
        if(opened)showFolder(null);
        if(selection.length)select([]);
        if(tools.selection)tools.stop();
        rememberRemoval(null);
      }
    }
    const next=current.map(p=>p.map(k=>{
      if(!k||isGroup(k)||isWidget(k)||k?.part)return k;
      const item=lookup.get(k);
      if(item)return item.id;
      // Keep the action alongside its owner while a drive or the app list is unavailable.
      const owner=decodeAction(k)?.owner;
      return known.has(k)||owner&&known.has(owner)&&!lookup.has(owner)?k:null;
    }));
    const placed=new Set(next.flat().flatMap(k=>isGroup(k)?k.members:[k]).filter(Boolean));
    if(only){
      const filled=fillHome(next,sorted);
      if(JSON.stringify(filled)!==JSON.stringify(pages))save(filled);
      localStorage.setItem(storage('known'),JSON.stringify([...new Set([...known,...apps.map(a=>a.id)])]));
      return;
    }
    const vpn=a=>/v2rayn|\bvpn\b/i.test(a.name);
    const firstVPN=!localStorage.getItem(storage('vpnShortcut'));
    const added=apps.filter(a=>shown(a)&&autoAdd&&!locked&&!placed.has(a.id)&&((known.size&&!known.has(a.id))||(firstVPN&&vpn(a))));
    added.sort((a,b)=>Number(vpn(b))-Number(vpn(a)));
    if(firstVPN&&apps.some(vpn))localStorage.setItem(storage('vpnShortcut'),'1');
    for(const app of added){
      let target=vpn(app)&&next[homeIndex]?.includes(null)?next[homeIndex]:next.find(p=>p.includes(null));
      if(!target){target=empty();next.push(target);}
      target[target.indexOf(null)]=app.id;
    }
    // Preserve the undo snapshot on an icon-only scan and let the drawer
    // clamp its index only if the current page no longer exists.
    if(JSON.stringify(next)!==JSON.stringify(pages))save(next);
    const updated=JSON.stringify([...new Set([...known,...apps.map(a=>a.id)])]);
    if(localStorage.getItem(storage('known'))!==updated)localStorage.setItem(storage('known'),updated);
    if(added.length)notify('Новые приложения · '+added.length);
  },[apps,only,only?hiddenApps:null]);
  useEffect(()=>{
    if(isBar)return;
    const unsubscribe=api?.listen(navigate);
    const key=e=>{
      if(e.defaultPrevented||e.isComposing)return;
      const arrow=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key);
      const typing=e.target.closest?.('input,textarea,select,[contenteditable=true],[role=textbox]');
      const plain=!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey;
      const browsing=(!panel||panel==='apps')&&!menu&&!tools.menu&&!moving&&!start.current?.drag;
      const grid=browsing&&!selection.length;
      const pageKey=e.key==='PageUp'||e.key==='PageDown';
      const movingSelection=selection.length>0&&(e.key==='ArrowLeft'||e.key==='ArrowRight');
      if(plain&&browsing&&!typing&&!folder&&!vertical&&(pageKey||movingSelection)&&
          !e.target.closest?.('[role=scrollbar],[role=slider],[role=spinbutton],dialog')){
        e.preventDefault();
        if((panel==='apps'?count:pages.length)>1){
          const index=shortcutGrid(false,panel==='apps').indexOf(document.activeElement);
          if(index>=0&&!selection.length)nextFocus.current={panel,index};
          flip(e.key==='PageUp'||e.key==='ArrowLeft'?-1:1);
        }
        return;
      }
      if(grid&&!typing&&offerUndo&&e.ctrlKey&&!e.altKey&&!e.metaKey&&e.code==='KeyZ'){
        e.preventDefault();undoRemoval();return;
      }
      if(grid&&plain&&(arrow||e.key==='Enter'||e.key==='Delete')&&
          (!typing||e.target===input.current&&e.key==='ArrowDown')&&
          !e.target.closest?.('[role=scrollbar],[role=slider],[role=spinbutton],dialog')){
        const items=shortcutGrid(folder,panel==='apps');
        const active=document.activeElement;
        const i=items.indexOf(active);
        if(arrow){
          e.preventDefault();
          moveShortcutFocus(items,e.key,sign=>{
            if(folder)return;
            if((panel==='apps'?count:pages.length)>1){
              nextFocus.current={panel,index:sign>0?0:Infinity};
              flip(sign);
            }else focusShortcut(items[sign>0?0:items.length-1]);
          });
          return;
        }
        if(i>=0){
          e.preventDefault();
          if(e.repeat)return;
          if(e.key==='Enter'){
            block.current=false;
            active.click();
          }else if(!panel&&!folder){
            if(locked){lockedNotice();return;}
            const slot=active.closest('[data-cell]');
            const item=slot&&resolve(home[Number(slot.dataset.cell)]);
            if(item&&item.id===active.dataset.app&&(!only||item.parts||item.command||item.homeFile)){
              nextFocus.current={panel,index:i};
              removeShortcut(item);
            }
          }
          return;
        }
      }
      if(e.key==='Escape'){e.preventDefault();navigate('back');}
      else if(panel==='edit'&&document.querySelector('.edit dialog[open]'))return;
      else if(folder||tools.menu||e.target!==input.current&&e.target.closest?.('input,textarea'))return;
      else if(panel==='recent'&&['ArrowLeft','ArrowRight'].includes(e.key))document.querySelector('.taskTrack')?.scrollBy({left:(e.key==='ArrowLeft'?-1:1)*innerWidth*.285,behavior:'smooth'});
      else if(e.key==='Enter'&&!e.isComposing&&panel==='apps'&&!menu&&e.target===input.current){
        if(filtered.length)open(filtered[drawer*limit]||filtered[0]);
        else if(matches[0]?.app?.homeFile)open(matches[0].app);
        else if(matches[0]?.windowItem)activateResult(matches[0].windowItem);
        else if(matches.length)findSetting(matches[0].key);
      }
      else if(plain&&panel==='edit'&&!typing&&['ArrowLeft','ArrowRight'].includes(e.key))flip(e.key==='ArrowLeft'?-1:1);
      else if(!panel&&!menu&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.trim()){
        navigate('search');setQuery(e.key);
      }
    };
    window.addEventListener('keydown',key);
    return ()=>{unsubscribe?.();window.removeEventListener('keydown',key);};
  });
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),feedbackDelay(isBar?5000:3000));return ()=>clearTimeout(timer);},[toast]);
  const settings=async (key,source)=>{close();try{if(await api.openSettings(key,source)===false)notify('Не удалось открыть параметры');}catch{notify('Не удалось открыть параметры');}};
  const findSetting=async key=>{
    dismissKeys();
    if(key==='@edge'){
      if(await api.edge('settings'))finder.record(query,key,'setting');
      else notify('Не удалось открыть параметры панели Edge');
      return;
    }
    if(key.startsWith('@')){
      finder.record(query,key,'setting');
      navigate({preference:key.slice(1)});finderReturn.current=query;return;
    }
    try{
      const local=localSetting(key);
      if(await (local||key==='system'?api.preferences('find',key):api.openSettings(key))){finder.record(query,key,'setting');close();}
      else notify('Не удалось открыть настройки');
    }catch{notify('Не удалось открыть настройки')}
  };
  const open=async item=>{
    if(block.current||moving||!item||selection.length)return;
    if(item.missing){setMenu(null);notify('Одно из приложений недоступно');return;}
    if(isGroup(item)){setMenu(null);showFolder({id:item.id,drawer:panel==='apps'});return;}
    close();
    try{
      if(item.homeFile){
        const result=await files.open(item);
        if(!result?.ok&&result?.error!=='cancelled')notify('Не удалось открыть «'+item.name+'». Проверьте доступ к диску и файлу.');
        return;
      }
      if(item.command){
        if(!await api.appAction(item.owner,item.command))notify('Действие недоступно');
        return;
      }
      if(!await api.launchApp(item.id))throw Error();
      if(panel==='apps'&&query&&normal(item.name).includes(normal(query)))finder.record(query,item.id);
    }
    catch{if(isBar)action('home');const message=item.parts?'Не удалось открыть группу окон':('Не удалось открыть '+item.name);notify(message);}
  };
  const menuTouch=useRef(null);
  const context=(app,x,y,parent=null)=>{
    if(block.current||pinch.current||start.current?.drag)return;
    if(start.current)start.current.held=true;
    menuTouch.current=null;
    const button=document.elementFromPoint?.(x,y)?.closest('[data-app]');
    const box=button?.dataset.app===app.id?button.querySelector('.symbol')?.getBoundingClientRect():null;
    const label=button?.querySelector('.label')?.getBoundingClientRect();
    const anchor=box?.width?{left:box.left,right:box.right,top:box.top,bottom:Math.max(box.bottom,label?.bottom||0)}:null;
    setToast('');setMenu({app,x,y,parent,anchor});
  };
  const showPreview=!!(menu?.app&&noticePrefs.preview&&counts.get(menu.app.id)&&api?.notifications);
  const showNotices=()=>{const app=menu.app;setMenu(null);navigate('notifications');filterNotices(app)};
  const canResize=menu&&!locked&&!panel&&!folder&&isGroup(menu.app)?resizeFolder(home,homeCols,menu.app.id):null;
  const save=next=>{localStorage.setItem(storage('pages'),JSON.stringify(next));setPages(next);};
  React.useLayoutEffect(()=>{
    if(isBar)return;
    const grid=homeCols+'x'+homeRows,previous=localStorage.getItem(storage('layoutGrid'));
    const from=localStorage.getItem(storage('layoutMode'));
    const rotated=from!==orientation&&['portrait','landscape'].includes(from);
    const joins=read(storage('overflow'),[]);
    let hints=null;
    if(rotated){
      clearTimeout(hold.current);cancelDrag();clearEdge();start.current=null;
      fingers.current.clear();pinch.current=0;block.current=false;
      select([]);setMenu(null);showFolder(null);setStack(null);
      if(['stack','deleteStack','widgets'].includes(panel))setPanel('');
      hints=positions(orientation,only);
      try{
        localStorage.setItem(storage('positions.'+from),JSON.stringify(placementHints(pages,joins,previous)));
      }catch{notify('Не удалось запомнить позиции значков');}
    }
    localStorage.setItem(storage('layoutMode'),orientation);
    localStorage.setItem(storage('layoutGrid'),grid);
    if(!hints&&pages.every(p=>p.length===capacity)&&(previous===grid||!pages.some(p=>p.some(isLargeTile))))return;
    const fit=rotated?rotatePages(pages,joins,homeCols,homeRows,hints):fitPages(pages,capacity,joins,homeCols);
    select([]);
    const home=fit.index[homeIndex]??0;
    setMoving(null);setPage(fit.index[page]??0);setHome(home);
    localStorage.setItem(storage('home'),String(home));
    localStorage.setItem(storage('overflow'),JSON.stringify(fit.overflow));
    save(fit.pages);
  },[capacity,homeCols,orientation]);
  function applyMode(single){
    if(single===only)return;
    try{
      const key=name=>screenKey(single,name);
      const init=single&&!localStorage.getItem(key('pages'));
      let next=init?pages:initialPages(single);
      let main=init?homeIndex:Number(localStorage.getItem(key('home')))||0;
      let joins=read(init?storage('overflow'):key('overflow'),[]);
      const grid=homeCols+'x'+homeRows;
      const rotated=!init&&localStorage.getItem(key('layoutMode'))!==orientation;
      if(rotated||!init&&localStorage.getItem(key('layoutGrid'))!==grid||next.some(p=>p.length!==capacity)){
        const fit=rotated?rotatePages(next,joins,homeCols,homeRows,positions(orientation,single)):fitPages(next,capacity,joins,homeCols);
        next=fit.pages;main=fit.index[main]??0;joins=fit.overflow;
      }
      if(!next[main])main=0;
      if(single)next=fillHome(next,sorted);
      commitMode(localStorage,single,{pages:next,main,joins,orientation,grid});
      close();setOnly(single);setPages(next);setHome(main);setPage(main);
    }catch{notify('Не удалось сохранить макет. Текущий экран сохранён');}
  }
  const lockedNotice=()=>notify('Расположение закреплено в настройках главного экрана');
  function choose(index){
    const raw=home[index],key=raw?.id||raw;
    select(list=>list.some(x=>x.page===page&&x.index===index)?list.filter(x=>x.page!==page||x.index!==index):[...list,{page,index,key}]);
  }
  // A pending undo belongs to this exact layout, including expanded folder cells.
  const [removal,rememberRemoval]=useState(null);
  useEffect(()=>files.prune(removal?.before),[pages,removal,files.links]);
  const offerUndo=removal&&removal.after===pages&&!locked&&!panel&&!menu&&!folder&&
    !moving&&!selection.length&&!toast&&removal.only===only;
  useEffect(()=>{
    if(!removal)return;
    if(!offerUndo){rememberRemoval(null);return}
    const timer=setTimeout(()=>rememberRemoval(null),feedbackDelay(6500));
    return ()=>clearTimeout(timer);
  },[removal,!!offerUndo]);
  function commitRemoval(next,items,message){
    if(!next||locked||!items.length)return;
    try{
      save(next);
      rememberRemoval({only,before:pages,after:next,items,message});
      setToast('');select([]);setMoving(null);setMenu(null);
    }catch{notify('Не удалось сохранить расположение ярлыков')}
  }
  function undoRemoval(){
    if(!offerUndo)return;
    rememberRemoval(null);
    try{
      if(localStorage.getItem(storage('pages'))!==JSON.stringify(pages)){
        notify('Расположение ярлыков уже изменилось');return;
      }
      save(removal.before);
      const target=removal.items[0].page;
      revealHome.current={page:target,slots:removal.items.filter(item=>item.page===target).map(item=>item.index)};
      setPage(target);
    }catch{notify('Не удалось вернуть ярлыки')}
  }
  function removeShortcut(item){
    const index=home.map(id).indexOf(item.id),raw=home[index];
    if(locked||!raw||folder||panel||only&&!item.parts&&!item.command&&!item.homeFile)return;
    const items=[{page,index,key:raw.id||raw}];
    commitRemoval(arrange(pages,items,page,0,'remove',homeCols),items,
      isGroup(item)?'Папка убрана с главного экрана':'Ярлык убран с главного экрана');
  }
  function batch(mode,target=page,at=0,held=null){
    const picked=held?selection.find(item=>item.page===held.page&&item.index===held.cell):null;
    const items=picked?[picked,...selection.filter(x=>x!==picked)]:selection;
    const next=arrange(pages,items,target,at,mode,homeCols);
    if(!next&&mode==='merge'){notify('Не удалось объединить эти ярлыки');return;}
    if(!next){notify(mode==='folder'?'Выберите разные приложения':'Нужно свободное место без повторяющихся ярлыков');return;}
    if(mode==='remove'){
      if(!only)commitRemoval(next,items,items.length===1?'Объект убран с главного экрана':'Убрано с главного экрана · '+items.length);
      return;
    }
    save(next);select([]);setMoving(null);
    if(mode==='folder'){
      const first=selection[0];
      setPage(first.page);showFolder({id:next[first.page][first.index].id,drawer:false});
    }else if(mode==='merge'){
      if(!isGroup(pages[target][at]))showFolder({id:next[target][at].id,drawer:false});
    }else if(mode==='move')setPage(target);
  }
  const putWidget=(item,index=-1,keep=false)=>{
    const result=widgetLayout(pages,homeCols,item,page,index);
    if(!result){notify('Для виджета здесь недостаточно места');return;}
    if(index===-1&&!pages.some(p=>p.some(x=>x?.id===item.id))){
      const other=orientation==='portrait'?'landscape':'portrait';
      if(!fitsOtherGrid(pages,result.pages,read(storage('overflow'),[]),appearance.prefs.otherGrid,positions(other,only))){
        return 'Для виджета не хватает места в '+(other==='portrait'?'книжной':'альбомной')+' ориентации. Поверните экран и освободите место.';
      }
    }
    save(result.pages);setPage(result.page);
    if(!keep){setMenu(null);setStack(null);setPanel('');}
  };
  const changeGroup=(group,added=[])=>{
    const {children,...plain}=group;
    const updated=plain.members.length>1;
    if(opened.drawer){
      const previous=tools.style.order;
      const next=updateDrawerGroup(drawerGroups,plain,added,previous);
      if(!next)return false;
      if(next.order!==previous)tools.replaceOrder(next.order);
      try{saveGroups(next.groups)}
      catch(e){
        if(next.order!==previous)tools.replaceOrder(previous);
        throw e;
      }
    }else save(updateHomeGroup(pages,page,plain,added,only));
    if(!updated)showFolder(null);
  };
  const revealApp=useRef(null);
  const locate=(item,filePage)=>{
    if(only||item.homeFile){
      const target=item.homeFile?filePage:pages.findIndex(p=>p.some(k=>k===item.id||k?.members?.includes(item.id)));
      if(!pages[target])return;
      const slot=pages[target].findIndex(k=>k===item.id||k?.members?.includes(item.id));
      if(slot<0)return;
      const source=pages[target][slot];
      if(!item.homeFile)finder.record(query,item.id);
      dismissKeys();close();setPage(target);
      if(isGroup(source))showFolder({id:source.id,drawer:false,reveal:item.id});
      else revealHome.current={page:target,slots:[slot]};
      return;
    }
    const parent=drawerGroups.find(g=>g.members.includes(item.id));
    finder.record(query,item.id);
    revealApp.current=parent?.id||item.id;
    dismissKeys();input.current?.blur();focusSearch(false);setQuery('');setMenu(null);
    if(parent){showFolder({id:parent.id,drawer:true,reveal:item.id});return}
    setTimeout(()=>{
      const selector='.appPages [aria-hidden=false] [data-app],.alphaGrid [data-app]';
      const tile=Array.from(document.querySelectorAll(selector)).find(node=>node.dataset.app===item.id);
      if(!tile)return;
      const icon=tile.querySelector('.symbol');
      icon?.classList.add('finderReveal');setTimeout(()=>icon?.classList.remove('finderReveal'),1450);
    },270);
  };
  React.useLayoutEffect(()=>{
    if(!revealApp.current||query)return;
    const pos=filtered.findIndex(a=>a.id===revealApp.current);
    revealApp.current=null;
    if(pos>=0){
      if(alpha.current)alpha.current.reveal(pos);else setDrawer(Math.floor(pos/limit));
    }
  },[filtered,query,limit]);
  const extract=(app,origin={...opened,page},index=-1,target=null,side='')=>{
    if(origin.drawer){
      const next=extractDrawer(drawerGroups,origin,app.id,side?null:target);
      if(!next)return;
      if(side)tools.positionExtracted(filtered,drawerGroups.find(g=>g.id===origin.id),app.id,target,side);
      revealApp.current=!side&&next.some(g=>g.id===target)?target:app.id;
      setQuery('');saveGroups(next);
    }else{
      if(locked){lockedNotice();return;}
      const result=extractShortcut(pages,origin,app.id,page,index,homeCols);
      if(!result)return;
      save(result.pages);setPage(result.page);
    }
    showFolder(null);setMenu(null);
  };
  const folderKeys=opened?.picked;
  const pickMembers=keys=>showFolder({...opened,picked:keys.length?keys:null});
  function moveMembers(from,keys,{create=false,index=-1,target=null,side='',join=null}={}){
    if(!from||!keys?.length||keys.some(k=>!shown(lookup.get(k)))){
      notify('Список приложений изменился');return;
    }
    if(from.drawer){
      if(join&&!filtered.some(a=>a.id===join&&!isGroup(a)))return;
      const result=takeDrawerMembers(drawerGroups,from,keys,side?null:target,create,join);
      if(!result)return;
      const source=drawerGroups.find(g=>g.id===from.id);
      const placed=result.made?[result.made.id]:keys;
      if(join)tools.positionExtracted(filtered,source,placed,join,'replace',keys);
      else if(!result.dest)tools.positionExtracted(filtered,source,placed,side?target:source.id,side||'after',keys);
      revealApp.current=result.dest?.id||placed[0];
      setQuery('');saveGroups(result.groups);
      showFolder(result.made?{id:result.made.id,drawer:true}:null);
    }else{
      if(locked){lockedNotice();return;}
      const result=takeHomeMembers(pages,from,keys,page,index,create,join);
      if(!result)return;
      if(!result.made)revealHome.current={page:result.page,slots:result.slots};
      save(result.pages);setPage(result.page);
      showFolder(result.made?{id:result.made.id,drawer:false}:null);
    }
    setMenu(null);
  }
  const folderBatch=folder&&folderKeys?{
    keys:folderKeys,cancel:()=>pickMembers([]),
    all:()=>pickMembers(folderKeys.length===folder.children.length?[]:folder.children.map(a=>a.id)),
    toggle:a=>{
      if(!block.current&&!moving)pickMembers(folderKeys.includes(a.id)?folderKeys.filter(k=>k!==a.id):[...folderKeys,a.id]);
    },
    take:()=>moveMembers({...opened,page},folderKeys),
    create:()=>moveMembers({...opened,page},folderKeys,{create:true}),
    copy:opened.drawer&&!only&&!locked?()=>copyHome(folderKeys.map(k=>lookup.get(k))):null
  }:null;
  function returnFromHidden(){
    if(origin.current==='hidden')return finishPreference();
    if(area==='drawerHidden')setPanel('apps');
    setArea('');
  }
  const selectedItems=tools.selection?filtered.filter(a=>tools.selection.includes(a.id)):[];
  const revealHome=useRef(null);
  React.useLayoutEffect(()=>{
    const pending=revealHome.current;
    if(!pending||panel)return;
    revealHome.current=null;
    if(page!==pending.page)return;
    const faces=pending.slots.map(i=>document.querySelector('[data-cell="'+i+'"] .symbol,[data-cell="'+i+'"] .expandedFace')).filter(Boolean);
    faces.forEach(el=>el.classList.add('finderReveal'));
    const timer=setTimeout(()=>faces.forEach(el=>el.classList.remove('finderReveal')),1450);
    return ()=>{clearTimeout(timer);faces.forEach(el=>el.classList.remove('finderReveal'))};
  },[page,panel,pages]);
  const selectedKeys=selectedItems.flatMap(a=>a.members||[a.id]);
  function pinFromFiles(tile){
    if(locked)return 'locked';
    if(moving||selection.length||tools.selection||area||panel==='edit')return 'busy';
    const previous=files.links.filter(link=>link.id===tile.id&&!link.unavailable).map(fileSlot);
    if(previous.some(id=>pages.some(p=>p.some(slot=>slot===id||slot?.members?.includes(id)))))return 'exists';
    const result=copyToHome(pages,pages[homeIndex]?homeIndex:page,files.remember([tile]));
    if(!result||result.pages===pages)return 'unavailable';
    save(result.pages);
    if(!panel&&!opened){revealHome.current={page:result.page,slots:result.slots};setPage(result.page)}
    return 'added';
  }
  function addFiles(result,at=-1){
    if(!result)return;
    if(locked){lockedNotice();return;}
    if(result.error==='limit'){notify('За один раз можно добавить до 48 ярлыков');return;}
    if(!result.items?.length){notify('Выберите доступную папку, документ или медиафайл на диске');return;}
    try{
      copyHome(files.remember(result.items),at);
      if(result.skipped)notify('Пропущено недоступных файлов · '+result.skipped);
    }catch{notify('Не удалось сохранить ярлыки')}
  }
  const transferringFiles=useRef(false);
  async function transferFiles(action,items){
    if(transferringFiles.current)return;
    transferringFiles.current=true;
    setMenu(null);
    const launch=action==='runas'||action==='open-with';
    const failed=action==='trash'?'Не удалось переместить файл в корзину':launch?'Не удалось открыть файл':action==='copy'?'Не удалось скопировать. Проверьте доступ к файлам':'Не удалось открыть меню «Поделиться»';
    try{
      const targets=items.map(app=>files.find(app.id));
      const result=launch||action==='trash'?await files.open(items[0],action):await api.transferHomeFiles(action,targets);
      if(result?.error==='cancelled')return;
      if(!result?.ok){notify(failed);return}
      const ids=new Set(items.map(t=>t.id));
      if(action==='trash'){
        const original=targets[0].id;
        for(const t of files.links)if(t.id===original)ids.add(fileSlot(t));
        // Read current layouts again after the asynchronous native confirmation.
        for(const mode of [false,true]){
          const key=screenKey(mode,'pages'),layout=read(key,mode===only?pages:[]);
          if(!layout.length)continue;
          const next=prunePages(layout,ids);
          localStorage.setItem(key,JSON.stringify(next));
          if(mode===only)setPages(next);
        }
        rememberRemoval(null);showFolder(null);notify('Файл перемещён в корзину');
      }
      select(prev=>prev.filter(x=>!ids.has(resolve(pages[x.page]?.[x.index])?.id)));
      if(action==='copy')notify('Скопировано в буфер · '+targets.length);
    }catch{notify(failed)}
    finally{transferringFiles.current=false}
  }
  async function chooseFiles(kind){
    setMenu(null);
    if(locked){lockedNotice();return;}
    try{addFiles(await api.chooseHomeFiles(kind))}
    catch{notify('Не удалось открыть окно выбора')}
  }
  function copyHome(entries,at=-1,merge=false,held=null){
    if(locked){lockedNotice();setMenu(null);return;}
    const reset=()=>{setMoving(null);setMenu(null);};
    if(!entries.length||entries.some(a=>!a)||tools.selection&&entries.length!==tools.selection.length){
      reset();notify('Список приложений изменился');return;
    }
    const anchor=held&&entries.find(a=>a.id===held);
    const items=anchor?[anchor,...entries.filter(a=>a!==anchor)]:entries;
    const result=copyToHome(pages,page,items,at,merge&&!!resolve(home[at]));
    if(!result){reset();notify('Не удалось добавить ярлыки');return;}
    if(!result.created)revealHome.current={page:result.page,slots:result.slots};
    if(result.pages!==pages)save(result.pages);
    close();setPage(result.page);
    if(result.created)showFolder({id:result.created,drawer:false});
    if(result.pages===pages)notify('Ярлык уже на этом экране');
  }
  const manageApps=mode=>{
    if(!selectedItems.length||selectedItems.length!==tools.selection.length){
      tools.stop();notify('Список приложений изменился');return;
    }
    if(mode==='hide'){
      if(!saveHidden([...hiddenApps,...selectedKeys])){notify('Не удалось сохранить список');return;}
      tools.stop();return;
    }
    if(mode==='folder'){
      const first=selectedItems.find(isGroup);
      const next={id:first?.id||'folder:'+crypto.randomUUID(),name:first?.name||'Папка',color:first?.color||0,members:[...new Set(selectedKeys)]};
      if(next.members.length<2)return;
      saveGroups([...drawerGroups.filter(g=>!tools.selection.includes(g.id)),next]);
      revealApp.current=next.id;
      tools.stop();showFolder({id:next.id,drawer:true});return;
    }
    copyHome(selectedItems);
  };
  const groupDrawer=(sources,destination)=>{
    const raw=key=>drawerGroups.find(g=>g.id===key)||key;
    const next=sources.reduce((folder,key)=>groupOf(folder,raw(key)),raw(destination));
    saveGroups([...drawerGroups.filter(g=>!sources.includes(g.id)&&g.id!==destination),next]);
    revealApp.current=next.id;
    setMenu(null);setMoving(null);tools.stop();showFolder({drawer:true,id:next.id});
  };
  const move=(origin,to,merge)=>{
    if(origin==null||to<0||to>=capacity)return;
    if(expandedFolder(pages[origin.page][origin.index])){
      const group=pages[origin.page][origin.index];
      const next=pages.map(p=>p.slice());
      if(page!==origin.page){
        next[origin.page]=next[origin.page].map(k=>k?.id===group.id||k?.part===group.id?null:k);
        if(next[page][to]!=null){setMoving(null);setMenu(null);notify('Для папки нужно свободное место 2 × 2');return;}
        next[page][to]=group;
      }
      const dest=resizeFolder(next[page],homeCols,group.id,to);
      if(dest){next[page]=dest;save(next);}
      else notify('Для папки нужно свободное место 2 × 2');
      setMoving(null);setMenu(null);return;
    }
    if(isWidget(pages[origin.page][origin.index])){
      putWidget(pages[origin.page][origin.index],to);setMoving(null);setMenu(null);return;
    }
    if(isWidget(home[to])||home[to]?.part){setMoving(null);return;}
    const next=moveShortcut(pages,origin,page,to,merge);
    save(next);setMoving(null);setMenu(null);
    if(merge&&next!==pages&&isGroup(next[page][to])&&!expandedFolder(next[page][to]))showFolder({id:next[page][to].id,drawer:false});
  };
  if(!wheel.current)wheel.current=createPageWheel();
  const direction=useRef(0);
  const flip=dir=>{
    if(panel==='apps'&&count>1){direction.current=dir;setDrawer(wrap(drawer+dir,count));}
    if((!panel||panel==='edit')&&pages.length>1){direction.current=dir;setPage(wrap(page+dir,pages.length));}
  };
  const scroll=e=>{
    if(vertical||e.target.closest('.finderMatches,.finderSuggestions,.finderHistory,.finderOptions'))return;
    if(panel==='edit'&&document.querySelector('.edit dialog[open]'))return;
    const amount=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(e.target.closest('.shortcuts')){e.target.closest('.shortcuts').scrollLeft+=amount;return;}
    if(tools.menu||folder||!amount||menu||panel==='quick'||panel==='expanded'||panel==='notifications'||panel==='appearance')return;
    const turn=wheel.current(e);
    if(!turn)return;
    if(document.activeElement?.matches('button[data-app]'))document.activeElement.blur();
    if(panel==='recent'){
      const line=document.querySelector('.taskTrack');
      if(!line||document.querySelector('.windowMenuCover'))return;
      const max=line.scrollWidth-line.clientWidth;
      const dest=turn>0&&line.scrollLeft>=max-2?0:turn<0&&line.scrollLeft<=2?max:line.scrollLeft+turn*innerWidth*.285;
      line.scrollTo({left:dest,behavior:'smooth'});return;
    }
    flip(turn);
  };
  const fingers=useRef(new Map()),pinch=useRef(0),edgeTimer=useRef(),edgeDir=useRef(0);
  const clearEdge=()=>{if(start.current?.drag)alpha.current?.stop();clearTimeout(edgeTimer.current);edgeDir.current=0;};
  useEffect(()=>clearEdge,[]);
  const distance=()=>{
    const [a,b]=fingers.current.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  };
  const endFinger=e=>{
    fingers.current.delete(e.pointerId);
    if(!fingers.current.size)pinch.current=0;
    clearEdge();
  };
  // The bottom band belongs to the separate DeX window even during pointer capture.
  const bottomBand=e=>e.clientY>=innerHeight-Math.round(Math.max(40,Math.min(60,innerHeight*.042+8)))-6;
  const overDock=e=>{
    const width=innerWidth<=600?innerWidth*.98-204:innerWidth<=940?innerWidth*.98-184-Math.min(28,innerWidth*.03)*3:innerWidth*.64;
    if(!bottomBand(e)||e.clientY>=innerHeight||e.clientX<0||e.clientX>=innerWidth)return false;
    return appearance.prefs.navLeft?e.clientX>=innerWidth-width:e.clientX<width;
  };
  function draggedPins(s){
    const rows=s.from?.picked?s.from.picked.map(key=>lookup.get(key)):
      tools.selection?selectedItems:
      selection.length?selection.map(x=>resolve(pages[x.page]?.[x.index])):
      [s.item?lookup.get(s.item)||filtered.find(a=>a.id===s.item):resolve(pages[s.page]?.[s.cell])];
    if(!rows.length||rows.some(a=>!a))return {error:'Не удалось найти приложение'};
    if(rows.some(includesFile))return {error:'Ярлыки файлов доступны на главном экране'};
    if(rows.some(isGroup)){
      if(rows.length===1)return {group:rows[0]};
      return {error:'Перетащите папку отдельно'};
    }
    const keys=[...new Set(rows.map(a=>a.id))];
    // Dragging a single app to a gap is intentional. A batch drag adds
    // only missing apps, so it cannot silently fill the dock with copies.
    const copy=keys.length===1&&!s.from?.picked&&!selection.length&&!tools.selection&&pinned.includes(keys[0])?freePin(pinned,keys[0]):undefined;
    return {keys,copy,add:copy?[copy]:keys.filter(key=>!(keys.length===1?pinned:pinnedApps).includes(key))};
  }
  function dropPins(s,x,join){
    if(locked){lockedNotice();return;}
    const {keys,add,copy,group,error}=draggedPins(s);
    if(error){notify(error);return;}
    const {before,center}=dockPlace(slots.current,pinned,x);
    if(center&&keys?.length===1&&pinBase(center.id)===keys[0])return;
    if(group)pinFolder(group,before);
    else if(join&&join.id===center?.id){
      api.dockFolder('include',join.id,keys.length===1?keys[0]:keys).then(ok=>{
        if(!ok)notify('Проверьте, есть ли приложения в папке');
      });
    }else{
      if(!add.length){notify('Уже в избранном');return;}
      if(add.length+pinned.length>10){notify('В избранном может быть до 10 приложений');return;}
      pin(insertPins(pinned,add,before),copy);
    }
    if(s.from?.picked)showFolder(null);
    if(tools.selection)tools.stop();
    if(selection.length)select([]);
  }
  const highlightDock=(s,over,x)=>{
    const {keys,add,group}=over&&!locked?draggedPins(s):{};
    const {before,center}=over?dockPlace(slots.current,pinned,x):{};
    const target=keys&&api?.dockFolder&&center&&!keys.includes(pinBase(center.id))?center:null;
    if(s.hover!==target?.id){
      clearTimeout(s.waitDock);s.hover=target?.id;
      if(s.join){s.join=null;api?.previewFavorite?.(null);}
      if(target)s.waitDock=setTimeout(()=>{
        if(start.current!==s||!s.drag||s.hover!==target.id)return;
        s.join=target;api.previewFavorite(null,target.id);
      },360);
    }
    const samePin=center&&keys?.length===1&&pinBase(center.id)===keys[0];
    const count=samePin?0:group?1:add?.length;
    const show=count&&!target&&pinned.length+count<=10;
    const signature=show?JSON.stringify([before,group?.id||add]):null;
    if((s.preview??null)===signature)return;
    s.preview=signature;
    if(preview){
      const items=show?(group?[group]:add.map(k=>({...lookup.get(pinBase(k)),appKey:k}))):[];
      setDockPreview(show?{before,items:items.map(a=>({...a,appKey:a.appKey||a.id,preview:true}))}:null);
    }else api?.previewFavorite?.(show?(group?{members:group.members,color:group.color}:add):null,null,before);
  };
  const insertionSide=(tile,x,from)=>{
    if(!tile||query||vertical)return '';
    const box=tile.getBoundingClientRect(),fraction=(x-box.left)/box.width;
    if(from){
      if(!from.drawer||tools.style.alpha)return '';
      if(!tile.dataset.app?.startsWith('folder:'))return fraction<.5?'before':'after';
    }
    return fraction<.28?'before':fraction>.72?'after':'';
  };
  const clearFolderDrag=s=>{
    clearJoin(s);
    folderPager.current?.stop();
    s.cover?.removeAttribute('data-lifted');
    s.tile?.removeAttribute('data-lifted');
    s.destination?.removeAttribute('data-drop-here');
  };
  // A second finger can page independently while the first owns a shortcut.
  // Keep s.page as the source, even when a drag crosses several screens.
  const dragPages=s=>{
    if(s.from&&!s.out&&!s.toHome)return;
    if(s.toHome||!panel)return {size:pages.length,select:setPage,track:'.homePages > .track'};
    if(panel==='apps'&&!vertical&&!query)return {size:count,select:setDrawer,track:'.appPages > .track'};
  };
  const turnPage=(view,dir)=>{
    direction.current=dir;
    view.select(n=>wrap(n+dir,view.size));
  };
  const watchEdge=(s,dir)=>{
    if(s.turn||dir===edgeDir.current)return;
    clearEdge();
    const view=dragPages(s);
    if(!dir||!view||view.size<2)return;
    edgeDir.current=dir;
    let left=view.size-1;
    const turn=()=>{
      if(start.current!==s||s.turn||edgeDir.current!==dir)return;
      clearJoin(s);
      turnPage(view,dir);
      if(--left>0)edgeTimer.current=setTimeout(turn,810);
    };
    edgeTimer.current=setTimeout(turn,450);
  };
  const finishTurn=s=>{
    if(!s?.turn)return;
    if(!s.turn.done&&s.turn.folder)s.turn.folder.finish();
    if(!s.turn.done&&s.turn.track)snapBack(s.turn.track);
    s.turn=null;
  };
  const cancelDrag=()=>{
    const s=start.current;
    pull.reset();
    if(s?.pull){start.current=null;fingers.current.clear();pinch.current=0;return;}
    if(!s?.drag)return;
    finishTurn(s);clearFolderDrag(s);
    if(s.toHome)setPage(s.page);
    if(s.from&&!s.from.drawer)setPage(s.from.page);
    highlightDock(s,false);s.hit?.removeAttribute('data-insert');s.hit?.classList.remove('combine');clearEdge();
    setMoving(null);start.current=null;fingers.current.clear();pinch.current=0;
  };
  useEffect(()=>{
    window.addEventListener('blur',cancelDrag);
    return ()=>window.removeEventListener('blur',cancelDrag);
  },[]);
  const canLift=s=>(!s.from?.picked||s.from.picked.includes(s.item))&&(!tools.selection||tools.selection.includes(s.item))&&
    !s.scrolling&&!s.drag&&!moving&&(!locked||panel==='apps')&&
    (!selection.length||selection.some(a=>a.page===s.page&&a.index===s.cell))&&
    ((!panel&&s.cell!=null&&(resolve(home[s.cell])||isWidget(home[s.cell])))||s.item);
  const lift=(s,root,x,y)=>{
    clearTimeout(hold.current);
    block.current=true;
    s.drag=true;s.source=s.item||id(home[s.cell]);s.pointer=s.contact;
    root.setPointerCapture?.(s.pointer);
    setMenu(null);setMoving({page:s.page,index:s.cell,item:s.item,x,y});
  };
  const liftCommand=({x,y,contact,root},key)=>{
    if(locked){lockedNotice();return}
    const item='action:'+menu.app.id+':'+key;
    if(!lookup.has(item)||start.current?.drag||selection.length||tools.selection)return;
    if(!root?.isConnected)return;
    try{root.setPointerCapture(contact)}catch{return}
    dismissKeys();input.current?.blur();
    clearTimeout(hold.current);
    block.current=true;
    start.current={x,y,page,contact,pointer:contact,item,source:item,drag:true,toHome:true,shortcut:true,cell:null};
    setMenu(null);setMoving({page,index:null,item,x,y,toHome:true,shortcut:true});
  };
  const taps=React.useMemo(doubleTap,[]);
  useEffect(()=>{
    taps.reset();
    window.addEventListener('blur',taps.reset);
    return ()=>window.removeEventListener('blur',taps.reset);
  },[taps,panel,page,menu,folder?.id,moving,selection.length]);
  const blankPage=e=>{
    if(panel||menu||folder||moving||tools.menu||selection.length||pinch.current||bottomBand(e))return null;
    const target=e.target;
    if(target.matches('.homeMargin,.homePages,.screen,main.desktop,.homePages .track,.homePages .slide'))return page;
    if(target.matches('.slot[data-cell]')&&!home[Number(target.dataset.cell)])return page;
    return null;
  };
  const down=e=>{
    taps.begin(e,blankPage(e));
    if(panel==='recent'||panel==='edit'){block.current=false;start.current=null;return;}
    const held=start.current;
    if(!held?.drag)pull.reset();
    // A long press has already selected the shortcut. Let a second hand
    // navigate even if the holding finger has not moved a single pixel.
    if(held?.held&&held.touch&&e.pointerType==='touch'&&held.contact!==e.pointerId&&
       !held.drag&&(!held.from||folderPager.current?.count>1)&&menu?.app&&!menu.info&&canLift(held)){
      lift(held,e.currentTarget,held.x,held.y);
    }
    if(held?.drag){
      e.stopPropagation();e.preventDefault();
      if(e.pointerType!=='touch'||held.turn||e.pointerId===held.pointer)return;
      const view=dragPages(held);
      const list=vertical&&!held.toHome&&(!held.from||held.out)&&alpha.current;
      const inside=held.from&&!held.out&&!held.toHome&&folderPager.current;
      if(!list&&(!view||view.size<2)&&!(inside?.count>1))return;
      clearEdge();
      clearJoin(held);
      const t=held.turn={id:e.pointerId,x:e.clientX,y:e.clientY,view};
      if(inside){inside.stop();t.folder=inside}
      else if(list)t.pan=list.begin(e);
      else{
        t.track=document.querySelector(view.track);
        // The shortcut menu's backdrop can still cover the dots in this event.
        const dot=Array.from(document.querySelectorAll('.pages button:not(.homeFinder)')).find(btn=>{
          const r=btn.getBoundingClientRect();
          return t.x>=r.left&&t.x<r.right&&t.y>=r.top&&t.y<r.bottom;
        });
        if(dot){
          const dest=Array.from(dot.parentNode.children).indexOf(dot);
          if(dest>=0&&dest<view.size){
            t.done=true;
            direction.current=dest>(held.toHome||!panel?page:drawer)?1:-1;
            view.select(dest);
          }
        }
      }
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    if(held?.held&&e.button!==0)return;
    if(folder&&!e.target.closest('.folderGrid .tile')){block.current=false;start.current=null;return;}
    if(e.pointerType==='touch'&&!panel&&!menu&&!folder&&!e.target.closest('.status')){
      fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(fingers.current.size>1){
        clearTimeout(hold.current);snapBack(start.current?.track||start.current?.widgetTrack);start.current=null;
        pinch.current=distance();block.current=true;return;
      }
    }
    block.current=false;start.current=null;clearTimeout(hold.current);
    if(e.button!==0||menu||tools.menu||e.target.closest('.drawerFoot,.drawerBatch,.alphaRail,.finderMatches,.finderSuggestions,.finderHistory,.finderOptions')||['widgets','stack','deleteStack','desktopSettings'].includes(panel)||e.target.closest('input,.bar,.status,.pages,.batchBar,.undoHome')||panel==='quick'||panel==='expanded'||panel==='notifications'||panel==='appearance')return;
    const cell=e.target.closest('[data-cell]');
    const item=(folder||panel==='apps')&&e.target.closest('.tile')?.dataset.app;
    start.current={x:e.clientX,y:e.clientY,cell:cell&&Number(cell.dataset.cell),item,page,contact:e.pointerId,touch:e.pointerType==='touch',pressed:Date.now(),delay:liftDelay()};
    if(vertical&&!folder&&e.target.closest('.alphaPages')){
      const pan=start.current.pan=alpha.current.begin(e);
      if(pan.interrupted){block.current=true;suppressRelease()}
    }
    if(folder&&item){
      const view=e.target.closest('.folderView'),grid=e.target.closest('.folderGrid');
      if(view&&grid)Object.assign(start.current,{
        from:{...opened,page},cover:view.closest('.folderCover'),rect:view.getBoundingClientRect(),
        tile:e.target.closest('.tile')
      });
    }
    const child=!panel&&!selection.length&&e.target.closest('.expandedFolder .inlineApp');
    if(child){
      const group=home[start.current.cell],tile=child.querySelector('button');
      Object.assign(start.current,{item:tile.dataset.app,tile,from:{id:group.id,page,inline:true},rect:child.closest('.expandedFolder').getBoundingClientRect()});
    }else if(cell&&isLargeTile(home[start.current.cell])){
      const box=cell.getBoundingClientRect(),w=home[start.current.cell];
      if(isWidget(w))start.current.widgetTrack=cell.querySelector('.widgetPages .track');
      start.current.grab={x:Math.floor((e.clientX-box.left)*w.width/box.width),y:Math.floor((e.clientY-box.top)*w.height/box.height)};
    }
    if(!panel&&!moving&&!selection.length&&!e.target.closest('button'))hold.current=setTimeout(()=>{
      block.current=true;start.current=null;suppressRelease();navigate('edit');
    },holdDelay());
  };
  const drag=e=>{
    taps.move(e);
    if(pinch.current){
      if(fingers.current.has(e.pointerId))fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const span=distance();
      if(!panel&&span&&span<pinch.current*.76&&pinch.current-span>30){
        pinch.current=0;fingers.current.clear();suppressRelease();navigate('edit');
      }
      return;
    }
    const s=start.current;if(!s)return;
    if(s.drag&&s.pointer!==e.pointerId){
      e.stopPropagation();
      const t=s.turn;
      if(!t||t.id!==e.pointerId||t.done)return;
      if(t.pan){alpha.current?.move(t.pan,e);return;}
      if(t.folder){t.folder.second(t,e);return}
      const dx=e.clientX-t.x,dy=e.clientY-t.y;
      if(Math.abs(dx)<Math.max(10,Math.abs(dy)*1.3)){snapBack(t.track);return;}
      if(t.track)followFinger(t.track,dx);
      if(Math.abs(dx)>=Math.min(112,innerWidth*.12)){
        t.done=true;
        turnPage(t.view,dx<0?1:-1);
      }
      return;
    }
    if(s.drag||Math.hypot(e.clientX-s.x,e.clientY-s.y)>12){
      clearTimeout(hold.current);block.current=true;
      if(s.scrolling===undefined)s.scrolling=e.pointerType!=='mouse'&&!menu&&Date.now()-s.pressed<s.delay;
      if(s.pan&&!s.drag&&(s.scrolling||(!s.item&&e.pointerType!=='mouse'))){
        s.panning=true;
        alpha.current?.move(s.pan,e);
        return;
      }
      if(s.from&&!s.from.inline&&s.scrolling){
        return;
      }
      if(!s.drag&&!panel&&isWidget(home[s.cell])&&s.scrolling&&home[s.cell].stack.length>1){
        s.swipeWidget=true;
        if(s.widgetTrack)followFinger(s.widgetTrack,e.clientX-s.x);
        return;
      }
      const dx=e.clientX-s.x,dy=e.clientY-s.y;
      if(s.pull){
        pull.track(s,dy,s.pull.kind);
        return;
      }
      if(s.scrolling&&!s.track&&!s.drag&&!moving&&!selection.length&&!tools.selection&&!folder&&!menu&&
         !s.grab&&!s.from&&Math.abs(dy)>Math.max(14,Math.abs(dx)*1.2)){
        const kind=!panel?(dy<0?'apps':appearance.prefs.pullNotices?'notifications':only?'':'apps'):
          panel==='apps'&&dy>0&&!query&&!vertical?'apps':'';
        if(kind){pull.track(s,dy,kind);return;}
      }
      if(canLift(s)&&(e.pointerType==='mouse'||menu||Date.now()-s.pressed>=s.delay)){
        lift(s,e.currentTarget,e.clientX,e.clientY);
      }
      if(s.drag){
        const over=overDock(e);
        if(s.shortcut&&Math.hypot(e.clientX-s.x,e.clientY-s.y)>12)s.moved=true;
        if(s.shortcut||!only&&panel==='apps'&&s.item&&!locked&&!s.from?.inline&&(!s.from||s.from.drawer)){
          // Cross the top or bottom of the app grid to expose the home screen.
          // Keep the pointer on the shell so the drawer can disappear under it.
          const y=e.clientY;
          if(!s.toHome&&!bottomBand(e)&&((y<Math.max(48,innerHeight*.084)&&s.y-y>20)||
             (y>innerHeight-Math.max(106,innerHeight*.155)&&y-s.y>20))){
            clearJoin(s);s.toHome=true;
            finishTurn(s);clearEdge();alpha.current?.stop();
            s.hit?.removeAttribute('data-insert');s.hit?.classList.remove('combine');
            s.hit=null;s.insert='';
            if(s.from)s.cover?.setAttribute('data-lifted','1');
            dismissKeys();input.current?.blur();
            setMoving({page:s.page,index:null,item:s.item,x:e.clientX,y,toHome:true});
          }
          if(s.toHome){
            highlightDock(s,over,e.clientX);
            const under=bottomBand(e)?null:document.elementFromPoint(e.clientX,y);
            const cell=under?.closest('[data-cell]')||null;
            if(s.destination!==cell){
              s.destination?.removeAttribute('data-drop-here');
              if(cell)cell.dataset.dropHere='1';
              s.destination=cell;
            }
            const hit=under?.closest('.tile');
            if(s.hit!==hit){
              s.hit?.classList.remove('combine');s.hit=hit;
              if(hit&&(hit.dataset.app!==s.item||selectedItems.length>1))hit.classList.add('combine');
            }
            const dir=bottomBand(e)?0:e.clientX<36?-1:e.clientX>innerWidth-36?1:0;
            watchEdge(s,dir);
            const badge=document.querySelector('.dragBadge');
            if(badge)badge.style.transform='translate3d('+e.clientX+'px,'+y+'px,0)';
            return;
          }
        }
        if(s.from){
          s.tile.dataset.lifted='1';
          const r=s.rect;
          if(!s.out&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){
            s.out=true;
            if(s.cover)s.cover.dataset.lifted='1';
          }
          if(s.out||s.turn)folderPager.current?.stop();
          else folderPager.current?.hover(e.clientX,e.clientY);
          const cell=s.out&&!over&&!s.from.drawer?document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]'):null;
          if(s.destination!==cell){
            s.destination?.removeAttribute('data-drop-here');
            if(cell)cell.dataset.dropHere='1';
            s.destination=cell;
          }
        }
        highlightDock(s,over,e.clientX);
        if(vertical&&!s.turn&&(!folder||s.out)&&!query)alpha.current?.hover(e);
        const dir=vertical||bottomBand(e)||(folder&&!s.out)||query?0:e.clientX<36?-1:e.clientX>innerWidth-36?1:0;
        watchEdge(s,dir);
        const hit=over||(folder&&!s.out)||query?null:document.elementFromPoint(e.clientX,e.clientY)?.closest('.tile');
        if(s.from)hoverJoin(s,hit,e,start);
        if(panel==='apps'&&(!s.from||s.out)&&!query){
          const insert=insertionSide(hit,e.clientX,s.from);
          if(hit!==s.hit||insert!==s.insert){
            s.hit?.removeAttribute('data-insert');s.hit?.classList.remove('combine');
            s.hit=hit;s.insert=insert;
            if(hit&&hit.dataset.app!==s.item&&!tools.selection?.includes(hit.dataset.app)){
              if(insert)hit.dataset.insert=insert;
              else if(!s.from||hit.dataset.app?.startsWith('folder:')&&hit.dataset.app!==s.from.id)hit.classList.add('combine');
            }
          }
        }else if(hit!==s.hit){s.hit?.classList.remove('combine');s.hit=hit;if(hit&&(!s.from||hit.dataset.app?.startsWith('folder:')&&hit.dataset.app!==s.from.id)&&!selection.some(x=>x.page===page&&x.index===Number(hit.closest('[data-cell]')?.dataset.cell))&&!isWidget(pages[s.page]?.[s.cell])&&hit.dataset.app!==s.source)hit.classList.add('combine');}
        const badge=document.querySelector('.dragBadge');
        if(badge)badge.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
        return;
      }
      if(folder)return;
      if(!s.drag&&!menu&&Math.abs(e.clientX-s.x)>Math.abs(e.clientY-s.y)&&
         ((!panel&&pages.length>1)||(panel==='apps'&&count>1))){
        const el=s.track||(s.track=document.querySelector('.track'));
        if(!el)return;
        followFinger(el,e.clientX-s.x);
      }
    }
  };
  const editAction=target=>{
    if(target==='widgets'&&locked)lockedNotice();
    else navigate(target);
  };
  const up=e=>{
    const active=start.current;
    if(taps.end(e,active&&!active.held&&!active.drag&&!active.pull&&!active.track&&!block.current?blankPage(e):null)){
      api.preferences('display-off').then(ok=>{
        if(ok===false)notify('Не удалось выключить экран');
      }).catch(()=>notify('Не удалось выключить экран'));
    }
    if(start.current?.drag&&start.current.pointer!==e.pointerId){
      e.stopPropagation();
      if(start.current.turn?.id===e.pointerId)finishTurn(start.current);
      return;
    }
    finishTurn(start.current);
    if(start.current?.drag){
      // A fast release can land while the incoming page is still translated.
      // Resolve the drop against its final geometry, including widget spans.
      folderPager.current?.settle();
      const view=dragPages(start.current);
      if(view)document.querySelector(view.track)?.getAnimations?.().forEach(a=>a.finish());
    }
    endFinger(e);
    clearTimeout(hold.current);
    const s=start.current;start.current=null;if(!s)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(s.pull){
      suppressRelease();
      const destination=pull.release(s,dx,dy);
      if(destination==='close')close();
      else if(destination)navigate(destination);
      return;
    }
    if(s.held&&!s.drag){suppressRelease();return;}
    if(s.panning){
      suppressRelease();
      if(alpha.current?.release(s.pan,e))close();
      return;
    }
    if(s.swipeWidget){
      if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)){
        if(s.widgetTrack)s.widgetTrack.dataset.offset=dx<0?-Math.abs(Number(s.widgetTrack.dataset.offset)||1):Math.abs(Number(s.widgetTrack.dataset.offset)||1);
        putWidget(stepWidget(home[s.cell],dx<0?1:-1),s.cell);
      }else snapBack(s.widgetTrack);
      return;
    }
    if(s.from&&!s.from.inline&&!s.drag)return;
    if(s.track){
      if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>48){flip(dx>0?-1:1);return;}
      snapBack(s.track);return;
    }
    if(selection.length){
      s.hit?.classList.remove('combine');setMoving(null);
      if(s.drag){
        const join=s.join;
        highlightDock(s,false);clearEdge();suppressRelease();
        if(bottomBand(e)){
          if(overDock(e))dropPins(s,e.clientX,join);
          return;
        }
      }
      if(!s.drag&&block.current)return;
      const hit=document.elementFromPoint(e.clientX,e.clientY);
      const cell=hit?.closest('[data-cell]');
      if(cell){
        const dest=Number(cell.dataset.cell);
        const combine=s.drag&&hit.closest('.tile')&&resolve(home[dest])&&!selection.some(x=>x.page===page&&x.index===dest);
        if(!home[dest]||s.drag)batch(combine?'merge':'move',page,dest,s.drag?s:null);
        else if(resolve(home[dest]))choose(dest);
        block.current=true;
      }
      return;
    }
    if(moving&&!s.drag&&Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)){flip(dx>0?-1:1);return;}
    if(s.drag||moving){
      s.hit?.removeAttribute('data-insert');s.hit?.classList.remove('combine');
      if(s.drag){
        const join=s.join;
        highlightDock(s,false);clearEdge();
        if(s.toHome){
          if(s.shortcut&&(!s.moved||locked||!lookup.has(s.item))){
            clearFolderDrag(s);suppressRelease();setPage(s.page);setMoving(null);return;
          }
          // Read the home slot before restoring the folder cover for cancellation.
          const hit=document.elementFromPoint(e.clientX,e.clientY);
          clearFolderDrag(s);suppressRelease();
          if(!bottomBand(e)){
            setMoving(null);setMenu(null);
            if(e.clientX<0||e.clientX>=innerWidth||e.clientY<0){setPage(s.page);return;}
            const cell=hit?.closest('[data-cell]');
            // Windows may deliver pointerup for a contact cancelled at the edge.
            // Only a real slot is a drop. Keep the drawer selection on cancel.
            if(!cell){setPage(s.page);return;}
            const dest=Number(cell.dataset.cell);
            if(home[dest]&&!hit.closest('.tile,.expandedFolder')){
              setPage(s.page);notify('Здесь нет свободного места');return;
            }
            const tile=lookup.get(s.item)||filtered.find(a=>a.id===s.item);
            copyHome(s.from?.picked?s.from.picked.map(k=>lookup.get(k)):tools.selection?selectedItems:[tile],dest,!!hit.closest('.tile,.expandedFolder'),s.item);
            return;
          }
        }
        if(bottomBand(e)&&!overDock(e)){
          suppressRelease();setMoving(null);setMenu(null);
          if(s.from){clearFolderDrag(s);if(!s.from.drawer)setPage(s.from.page);}
          return;
        }
        if(s.from){
          suppressRelease();
          const hit=document.elementFromPoint(e.clientX,e.clientY);
          const join=releasedJoin(s,hit?.closest('.tile'),e);
          clearFolderDrag(s);
          if(!overDock(e)){
            setMoving(null);setMenu(null);
            if(!hit||e.clientX<0||e.clientX>=innerWidth||e.clientY<0||e.clientY>=innerHeight){
              if(!s.from.drawer)setPage(s.from.page);
              return;
            }
            if(s.from.inline&&hit.closest('.expandedFolder')?.dataset.app===s.from.id){
              const key=hit.closest('.inlineApp')?.querySelector('button')?.dataset.app;
              const group=pages[s.from.page][s.cell];
              if(key&&key!==s.item&&group?.members.includes(key)&&group.members.includes(s.item)){
                const members=group.members.slice(),to=members.indexOf(key);
                members.splice(members.indexOf(s.item),1);members.splice(to,0,s.item);
                save(pages.map((p,n)=>n===s.from.page?p.map(k=>k===group?{...group,members}:k):p));
              }
            }else if(s.out){
              const cell=hit.closest('[data-cell]');
              const tile=hit.closest('.tile');
              const side=join?'':insertionSide(tile,e.clientX,s.from);
              if(!side&&tile?.dataset.app===s.from.id)return;
              if(s.from.picked||join){
                const keys=[s.item,...(s.from.picked||[]).filter(k=>k!==s.item)];
                moveMembers(s.from,keys,{index:cell?Number(cell.dataset.cell):-1,target:tile?.dataset.app,side,join});
              }else extract({id:s.item},s.from,cell?Number(cell.dataset.cell):-1,tile?.dataset.app,side);
            }else if(folder){
              const members=reorderFolder(folder.members,s.item,hit,e,s.from.picked);
              if(members){
                changeGroup({...folder,members});
                if(s.from.picked)pickMembers([]);
              }
            }
            return;
          }
        }
        if(overDock(e)){
          suppressRelease();setMoving(null);setMenu(null);
          if(s.from&&!s.from.drawer)setPage(s.from.page);
          if(!isWidget(pages[s.page]?.[s.cell])||s.item)dropPins(s,e.clientX,join);
          return;
        }
        if(folder||query){setMoving(null);return;}
      }
      const hit=document.elementFromPoint(e.clientX,e.clientY);
      if(s.drag&&s.item){
        const target=hit?.closest('.tile'),dest=target?.dataset.app;
        const sources=tools.selection?selectedItems.map(a=>a.id):[s.item];
        suppressRelease();setMoving(null);
        if(!sources.includes(s.item)||sources.includes(dest))return;
        if(!dest&&!vertical&&hit?.closest('.appPages .grid')&&filtered.length){
          const last=filtered.findLast(a=>!sources.includes(a.id));
          if(last)tools.move(filtered,sources,last.id,true);
          tools.stop();
        }else if(dest){
          const side=insertionSide(target,e.clientX);
          if(side){tools.move(filtered,sources,dest,side==='after');tools.stop();}
          else groupDrawer(sources,dest);
        }
        return;
      }
      const target=hit?.closest('[data-cell]');
      if(target){
        block.current=true;
        let dest=Number(target.dataset.cell);
        if(s.grab){
          const grid=target.closest('.desktop').getBoundingClientRect();
          const item=pages[s.page][s.cell];
          const col=Math.floor((e.clientX-grid.left)*homeCols/grid.width)-s.grab.x;
          const row=Math.floor((e.clientY-grid.top)*homeRows/grid.height)-s.grab.y;
          dest=Math.max(0,Math.min(homeCols-item.width,col))+homeCols*Math.max(0,Math.min(homeRows-item.height,row));
        }
        if(moving&&page!==moving.page&&home.map(id).includes(id(pages[moving.page][moving.index]))){setMoving(null);notify('На этом столе уже есть такой ярлык');}
        else move(moving||{page:s.page,index:s.cell},dest,!!hit.closest('.tile'));
      }
      else if(s.drag)setMoving(null);
      return;
    }
    if(folder||menu||!block.current)return;
    if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>48)flip(dx>0?-1:1);
    else if(!panel&&dy< -54)navigate('apps');
    else if(!panel&&s.scrolling&&!s.grab&&!s.from&&!selection.length&&dy>Math.max(54,Math.abs(dx)*1.16)){
      if(appearance.prefs.pullNotices)navigate('notifications');
      else if(!only)navigate('apps');
    }
    else if(panel==='apps'&&dy>65)close();
  };
  function followFinger(el,offset){
    el.getAnimations?.().forEach(a=>a.cancel());
    const diff=Math.max(-el.clientWidth,Math.min(el.clientWidth,offset));
    el.dataset.offset=diff;
    el.style.transform='translate3d('+diff+'px,0,0)';
  }
  function snapBack(track){
    if(!track?.style.transform)return;
    const before=track.style.transform;track.style.transform='';delete track.dataset.offset;
    track.animate?.([{transform:before},{transform:'translateX(0)'}],{duration:200,easing:'ease-out'});
  }
  const switchTo=async (id,minimizeId)=>{
    if(await (minimizeId?api.focusWindow(id,minimizeId):api.focusWindow(id)).catch(()=>false)){
      if(!isBar)close();
    }else notify(minimizeId?'Не удалось свернуть активное окно':decodePair(id?.slice(6))?'Не удалось открыть группу окон':'Не удалось переключить окно');
  };
  const capture=async()=>{
    setToast('');
    const message=await api.screenshot().catch(()=>'Не удалось сделать снимок');
    if(typeof message==='string'&&message&&!message.startsWith('Снимок'))notify(message);
  };
  const appTile=a=><Tile key={a.id} app={a} selected={tools.selection?.includes(a.id)} open={tools.selection?entry=>{if(!block.current)tools.toggle(entry);}:open} menu={tools.selection?null:context}/>;
  const visibleDock=previewPins(dock,dockPreview);
  const bar=<Bar remotePad={remotePad} reminder={reminder} onDesktop={barOnDesktop} gestures={!!navigation?.gestures} combine={combineDock} prefs={appearance.prefs} dock={visibleDock.map(w=>dockVisible(w,hiddenApps)).filter(Boolean)} {...{action,switchTo,capture}} feedback={isBar?toast:''}/>;
  const heldStack=moving&&start.current?.drag?(folderKeys?folderKeys.map(k=>lookup.get(k)).filter(Boolean):tools.selection?selectedItems:selection.map(x=>resolve(pages[x.page]?.[x.index])).filter(Boolean)):[];
  if(isBar)return <Counts.Provider value={counts}>
    {bar}
  </Counts.Provider>;
  return <Live.Provider value={live}><Counts.Provider value={counts}><div className={'screen '+appearance.wall+(labels?'':' noLabels')} style={appearance.style} onWheel={scroll} onPointerDownCapture={down} onPointerMoveCapture={drag}
    onPointerUpCapture={up} onLostPointerCapture={e=>{
      if(e.target!==e.currentTarget)return;
      if(start.current?.turn?.id===e.pointerId)finishTurn(start.current);
      else if(start.current?.pointer===e.pointerId)cancelDrag();
    }} onPointerCancel={e=>{
      taps.reset();
      const s=start.current;
      if(s?.drag&&s.pointer!==e.pointerId){
        if(s.turn?.id===e.pointerId)finishTurn(s);
        return;
      }
      cancelDrag();endFinger(e);clearTimeout(hold.current);snapBack(s?.track||s?.widgetTrack);start.current=null;
    }}>
    {appearance.mat&&<div className="wallMat" aria-hidden="true"/>}
    {workspace>0&&!panel&&<button className="currentDesk" onClick={()=>navigate('recent')}><Monitor size={16}/>Рабочий стол {workspace}</button>}
    <Status navigate={navigate} session={quiet.focus?.current} quiet={quiet.active} badges={badges.filter(n=>visibleDuringQuiet(quiet,'icons',n))} icons={noticePrefs.icons}/>
    {!!selection.length&&<Selection only={only} selection={selection} cancel={()=>select([])} group={()=>batch('folder')} remove={()=>batch('remove')} create={()=>batch('move',pages.length)}>
      <FileActions items={selection.map(x=>resolve(pages[x.page]?.[x.index]))} run={transferFiles}/>
    </Selection>}
    {(moving?.toHome||!['apps','recent','edit','widgets','stack','deleteStack','desktopSettings'].includes(panel))&&<>
      <div className="homeMargin" aria-hidden="true" onClick={e=>e.stopPropagation()} onContextMenu={e=>e.preventDefault()}/>
      <Carousel count={pages.length} index={page} kind="homePages" direction={direction} render={(n,active)=>
      <main className="desktop" data-file-drop={!locked&&!panel&&!folder&&!menu&&!selection.length&&!moving?'':undefined} onContextMenu={e=>{e.preventDefault();if(!selection.length&&!e.target.closest('button')&&!touchContext(e)){
        clearTimeout(hold.current);start.current=null;navigate('edit');
      }}}>
        {pages[n].map((k,i)=>{
          if(k?.part)return null;
          const app=resolve(k),widget=isWidget(k),large=isLargeTile(k);
          const checked=selection.some(x=>x.page===n&&x.index===i);
          return <div key={i} data-cell={active?i:undefined} style={{gridColumn:(i%homeCols+1)+' / span '+(large?k.width:1),gridRow:(Math.floor(i/homeCols)+1)+' / span '+(large?k.height:1)}}
            className={'slot'+(moving?.page===n&&moving.index===i?' selected':'')+(checked?' chosen':'')}>
            {widget&&!selection.length?<Widget w={k} Carousel={active?Carousel:null} label={appearance.prefs.widgetLabels} hold={()=>{
              if(block.current||pinch.current)return;
              if(locked){lockedNotice();return;}
              const s=start.current;if(s)setMenu({widget:i,x:s.x,y:s.y});
            }} activate={type=>{if(!block.current&&!menu)(type==='search'?navigate('search'):settings(type==='battery'?'battery':'date'))}}/>:
            widget?<div className="wTile"><WidgetFace w={k}/></div>:app&&expandedFolder(k)?
            <ExpandedFolder {...{app,open,Icon,Tile}} menu={selection.length?null:context}/>:app&&<Tile app={app} open={open} menu={selection.length?null:context}/>}
            {app&&!!selection.length&&<span className="marked">{checked&&<Check/>}</span>}
          </div>;
        })}
      </main>}/>
      <Pages count={pages.length} index={page} go={setPage} home={homeIndex}
        search={appearance.prefs.homeFinder&&!moving&&!selection.length&&!panel?()=>navigate('search'):null}/>
    </>}
    {visiblePanel&&!moving?.toHome&&<div ref={pull.layer} className={'overlay '+(visiblePanel==='expanded'?'quick':visiblePanel)} onClick={e=>{if(e.target===e.currentTarget&&!block.current)finishPreference();}}>
      {['quick','notifications','expanded'].includes(visiblePanel)&&<Panels key={visiblePanel+origin.current} kind={visiblePanel} onLaunched={close} fromSettings={noticeEntry(origin.current)} filter={noticeFilter} close={finishPreference} {...{settings,notify,theme,toggleTheme}} switchPanel={()=>navigate(panel==='notifications'?'quick':'notifications')}/>} 
      {['stack','deleteStack'].includes(panel)&&isWidget(home[stackTarget?.index])&&<StackEditor
        w={home[stackTarget.index]} back={close} confirm={panel==='deleteStack'} add={()=>setPanel('widgets')}
        change={item=>putWidget(item,stackTarget.index,item.stack.length>1)}/>}
      {panel==='widgets'&&<WidgetLibrary current={stackTarget&&home[stackTarget.index]} back={()=>navigate('back')} accept={w=>{const error=putWidget(w,stackTarget?.index,stackTarget?.edit);if(stackTarget?.edit)setPanel('stack');return error}}/>}
      {panel==='desktopSettings'&&(area==='homeMode'?<HomeMode only={only} apply={applyMode} back={()=>navigate('back')}/>:area==='nav'?<NavigationSettings appearance={appearance} back={()=>navigate('back')}/>:area==='multiCorner'?<CornerPage back={()=>navigate('back')}/>:area==='multi'?<MultiWindowSettings corner={()=>setArea('multiCorner')} settings={settings} back={()=>navigate('back')}/>:(area==='hidden'||area==='drawerHidden')?<HiddenApps apps={apps} hidden={hiddenApps} Icon={Icon}
        cancel={returnFromHidden} save={ids=>{if(saveHidden(ids))returnFromHidden();else notify('Не удалось сохранить список приложений');}}/>:area?<GridPicker key={orientation} area={area} prefs={appearance.prefs} change={appearance.change} back={()=>navigate('back')}/>:<DesktopSettings only={only} hideApps={()=>setArea('hidden')} edge={api?.edge?()=>api.edge("settings"):null} appearance={appearance} back={()=>navigate('back')} grid={setArea}/>)}
      {panel==='appearance'&&<Appearance close={finishPreference} {...{appearance,theme,toggleTheme,notify,area}} setArea={key=>!key&&origin.current==='palette'?finishPreference():setArea(key)}/>}
      {visiblePanel==='apps'&&tools.menu==='finderSources'&&<FinderSources finder={finder} tools={tools} apps={sorted} Icon={Icon}/>}
      {visiblePanel==='apps'&&tools.menu!=='finderSources'&&<section role="dialog" aria-label={only?'Поиск':'Все приложения'} className={'catalog'+(only&&!query?' findOnly':'')}>
        {!!filtered.length&&(vertical?<AlphabetDrawer key={query} controller={alpha} items={filtered} columns={drawerCols} rows={drawerRows} tile={appTile}/>:
          <Carousel kind="appPages" key={query} count={count} index={drawer} direction={direction} render={n=>
            <div className="grid" style={{'--rows':appRows}}>{filtered.slice(n*limit,(n+1)*limit).map(appTile)}</div>}/>)} 
        {(!only||!!query)&&!filtered.length&&!matches.length&&<div style={{flex:1,display:'grid',placeItems:'center'}}>Ничего не найдено</div>}
        {!vertical&&!!filtered.length&&<Pages count={count} index={drawer} go={setDrawer}/>}
        {(searching||only)&&!query&&!tools.selection&&<RecentQueries finder={finder} shown={key=>searchable(lookup.get(key))}
          restore={text=>{setQuery(text);setDrawer(0);input.current?.focus()}} clear={()=>finderMenu('clearFinder')}/>}
        <Finder key={'finder:'+query} {...{matches,suggestions,Icon,open,locate}} compact={!!filtered.length} find={findSetting} activate={activateResult}/>
        {tools.selection?<DrawerSelection tools={tools} locked={locked} canGroup={selectedItems.length>1} apply={manageApps}/>:<div className="drawerFoot">
        <label><Search size={16}/><input placeholder="Искать" aria-label="Поиск приложений" value={query} ref={input} onFocus={()=>focusSearch(true)} onChange={e=>{setQuery(e.target.value);setDrawer(0);}}/>
          {query&&<button className="finderClear" aria-label="Очистить поиск" onMouseDown={e=>e.preventDefault()} onClick={e=>{e.preventDefault();setQuery('');setDrawer(0);input.current?.focus()}}><X size={18}/></button>}</label>
        {only?<button className="drawerMore" aria-label="Настройки поиска" data-finder onClick={()=>finderMenu('finder')}><Settings size={21}/></button>:
        <MoreApps tools={tools} options={()=>finderMenu('finder')} allowSelection={!query&&!!filtered.length} order={alpha=>{tools.sort(alpha);setQuery('');setDrawer(0);}} hide={()=>{
          tools.stop();setPanel('desktopSettings');setArea('drawerHidden');
        }}/>}
        {['finder','clearFinder','clearFinderSettings'].includes(tools.menu)&&<FinderOptions finder={finder} tools={tools} apps={sorted}/>} 
        </div>}
      </section>}
      {panel==='recent'&&moveFrom&&<CaptionDestination key={moveFrom.ticket} request={moveFrom} {...{api,close,notify}}/>}
      {panel==='recent'&&!moveFrom&&<Recents splitBinding={splitBinding} cancelSplitApp={cancelShortcutSplit} visited={visited} clearHistory={()=>rememberApp([])} pinned={pinnedApps} launch={open} DropPreview={DropPreview} key={splitFrom||splitApp} splitApp={splitApp} splitFrom={splitFrom} splitSide={splitFrom||splitApp?splitSide:null} apps={apps.filter(shown)} api={api} workspace={workspace} Icon={Icon} close={()=>navigate('home')} notify={notify}/>}
      {panel==='edit'&&<PageEditor {...{only,pages,page,homeIndex,locked,labels,empty,setPage,resolve,close,flip,notify,Icon,Pages,editAction}}
        commit={(next,active,main,joins)=>{
          const keys=[storage('pages'),storage('home'),storage('overflow')];
          const values=[JSON.stringify(next),String(main),JSON.stringify(joins)];
          const old=keys.map(k=>localStorage.getItem(k));
          try{
            keys.forEach((k,i)=>{if(values[i]!==old[i])localStorage.setItem(k,values[i]);});
          }catch{
            keys.forEach((k,i)=>{if(old[i]===null)localStorage.removeItem(k);else localStorage.setItem(k,old[i]);});
            notify('Не удалось сохранить расположение экранов');return false;
          }
          setPages(next);setPage(active);setHome(main);
          return true;
        }} joins={read(storage('overflow'),[])}/>} 
    </div>}
    {folder&&!moving?.shortcut&&<div className="folderCover" onClick={e=>{if(e.target===e.currentTarget)showFolder(null)}}>
      <FolderView batch={folderBatch} key={folder.id} design={opened.design} reveal={opened.reveal} pager={folderPager} cols={appearance.prefs.folderCols} locked={locked&&!opened.drawer} {...{folder,change:changeGroup,close:()=>showFolder(null),open,Icon,Tile,menu:context}}
        options={folderOptions(sorted,folder,opened.drawer?drawerGroups:only?pages.flat():[])}/>
    </div>}
    {moving&&panel==='apps'&&!only&&!moving.toHome&&!locked&&<div className="toHomeHint"><Home size={18}/>На главный экран</div>}
    {moving?.toHome&&<div className="toHomeHint cancelDrop"><X size={18}/>Отмена</div>}
    {api?.homePlaced&&<DockToHome {...{api,Icon,notify,locked,pages,page,setPage,direction,save,resolve,dock,showFolder,followFinger,snapBack}}
      disabled={!!(visiblePanel||panel||menu||folder||moving||selection.length||stackTarget)}/>}
    {moving&&start.current?.drag&&<div className="dragBadge" style={{transform:'translate3d('+moving.x+'px,'+moving.y+'px,0)'}}>
      {heldStack.filter(a=>a.id!==start.current.source).slice(0,2).reverse().map((app,i,list)=>
        <span key={app.id+'-'+i} aria-hidden="true" className="dragLayer" style={{'--depth':list.length-i}}><Icon app={app}/></span>)}
      {isWidget(pages[moving.page]?.[moving.index])?<WidgetFace w={pages[moving.page][moving.index]}/>:<Icon app={moving.item?(lookup.get(moving.item)||filtered.find(a=>a.id===moving.item)):resolve(pages[moving.page][moving.index])}/>}{Math.max(selection.length,selectedItems.length,folderKeys?.length||0)>1&&<b>{Math.max(selection.length,selectedItems.length,folderKeys?.length||0)}</b>}</div>}
    {menu?.info&&<ShortcutInfo app={menu.app} {...{api,Icon,notify,close}} launch={open} back={()=>setMenu(null)}/>}
    {menu&&!menu.info&&<div className="cover" onPointerDownCapture={e=>{
      if(e.button===0)menuTouch.current=e.pointerId;
    }} onClickCapture={e=>{
      // Windows can deliver a second context menu or compatibility click on lift.
      // Only a fresh tap on the open menu may invoke or dismiss it.
      if(menu.app&&e.detail!==0&&menuTouch.current==null){e.stopPropagation();e.preventDefault();}
    }} onClick={e=>{if(!e.target.closest('.wAdjust'))setMenu(null)}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}}>
      <ShortcutMenu menu={menu}>
        {menu.placement?<div className="shortcutPositions" onClick={e=>e.stopPropagation()}>
          <WindowPositions back={()=>setMenu({...menu,placement:false})} arrange={splitShortcut}/>
        </div>:menu.widget!=null?<WidgetMenu w={home[menu.widget]} update={(w,keep)=>putWidget(w,menu.widget,keep)}
          edit={()=>{setStack({index:menu.widget,edit:true});setMenu(null);setPanel('stack')}}
          removeAll={()=>{setStack({index:menu.widget});setMenu(null);setPanel('deleteStack')}}
          library={()=>{setStack({index:menu.widget});setMenu(null);setPanel('widgets')}}/>:<>
        <div className="shortcutHead">
          <button onClick={()=>open(menu.app)}><Icon app={menu.app}/><span>{menu.app.name}</span></button>
          {!isGroup(menu.app)&&!menu.app.parts&&!menu.app.command&&!menu.app.homeFile&&<button aria-label="О приложении" onClick={e=>{e.stopPropagation();setMenu({...menu,info:true})}}><Info size={21}/></button>}
        </div>
        {!isGroup(menu.app)&&!menu.app.parts&&!menu.app.command&&!menu.app.homeFile&&!menu.app.missing&&api?.getWindows&&api?.closeWindows&&
          <ShortcutClose key={menu.app.id} app={menu.app} api={api} notify={notify} dismiss={()=>setMenu(null)}/>}
        {!isGroup(menu.app)&&!menu.app.parts&&!menu.app.command&&!menu.app.homeFile&&!menu.app.missing&&api?.windowMode&&
          <ShortcutWindows {...{api,close,notify}} id={menu.app.id} choose={()=>setMenu({...menu,placement:true})}/>}
        {menu.app.id==='files'&&!locked&&<FileChoices choose={chooseFiles}/>}
        {menu.app.homeFile&&<FileActions items={[menu.app]} run={transferFiles}/>} 
        <AppActions app={menu.app} close={close} fail={notify} liftCommand={liftCommand}/>
        {showPreview?<ShortcutNotices key={menu.app.id} app={menu.app} count={counts.get(menu.app.id)} quiet={quiet} all={showNotices} opened={close}/>:
          !!totals.get(menu.app.id)&&<button className="noticeShortcut" onClick={showNotices}><Bell size={16}/>Уведомления <span>{totals.get(menu.app.id)}</span></button>}
        {isGroup(menu.app)&&!folder&&<button data-folder-settings onClick={()=>{
          showFolder({id:menu.app.id,drawer:panel==='apps',design:true});setMenu(null);
        }}><Settings size={17}/>Настройки папки</button>}
        {isGroup(menu.app)&&!locked&&!panel&&!folder&&<button data-resize-folder disabled={!canResize} onClick={()=>{
          if(canResize)save(pages.map((p,n)=>n===page?canResize:p));
          setMenu(null);
        }}>{expandedFolder(menu.app)?<><Minimize2 size={16}/>Уменьшить</>:<><Maximize2 size={16}/>{canResize?'Увеличить':'Нет места для 2 × 2'}</>}</button>}
        {panel==='apps'&&!only&&<button data-copy-home onClick={()=>copyHome([menu.app])}><Home size={18}/>На главный экран</button>}
        {locked&&panel!=='apps'?<button onClick={()=>navigate('desktopSettings')}><Settings size={16}/>Расположение закреплено</button>:(folder||menu.parent)?<button onClick={()=>extract(menu.app,menu.parent?{id:menu.parent,page}:undefined)}><CircleMinus size={16}/>Убрать из папки</button>:
        isGroup(menu.app)?<button onClick={()=>{
          if(panel==='apps'){saveGroups(drawerGroups.filter(g=>g.id!==menu.app.id));setQuery('');setDrawer(0);}
          else{
            const next=pages.map(p=>p.slice());
            next[page]=home.map(k=>k?.id===menu.app.id||k?.part===menu.app.id?null:k);
            for(const key of menu.app.members)if(!next[page].includes(key))placeApp(next,page,key);
            const index=home.findIndex(k=>k?.id===menu.app.id);
            if(index>=0)commitRemoval(next,[{page,index}],'Папка расформирована');
          }
          setMenu(null);
        }}><FolderOpen size={16}/>Расформировать папку</button>:null}
        {isGroup(menu.app)&&!includesFile(menu.app)&&!locked&&<button onClick={()=>pinFolder(menu.app)}><Pin size={16}/>В избранное</button>}
        {!isGroup(menu.app)&&!menu.app.homeFile&&<button onClick={()=>{
          pin(menuPin?pinned.filter(k=>k!==menuPin):[...pinned,menu.app.id]);setMenu(null);
        }}><Pin size={16}/>{menuPin?'Убрать из избранного':'В избранное'}</button>}
        {panel==='apps'&&!folder&&query&&<button data-locate onClick={()=>locate(menu.app)}><MapPin size={16}/>{only?'Показать на главном экране':'Показать в меню приложений'}</button>}
        <div className="shortcutFooter">
        {(folder||menu.parent)&&(!locked||panel==='apps')&&!query&&<button data-select-folder onClick={()=>{
          showFolder({...opened,id:menu.parent||folder.id,drawer:panel==='apps',picked:[menu.app.id]});setMenu(null);
        }}><Check size={16}/>Выбрать</button>}
        {!only&&panel==='apps'&&!folder&&!query&&<button data-select onClick={()=>{tools.select([menu.app.id]);setMenu(null)}}><Check size={16}/>Выбрать</button>}
        {!locked&&!panel&&!folder&&!menu.parent&&home.map(id).includes(menu.app.id)&&<button data-select="true" onClick={()=>{choose(home.map(id).indexOf(menu.app.id));setMenu(null);}}><Check size={16}/>Выбрать</button>}
        {!locked&&!panel&&!folder&&!menu.parent&&(!only||menu.app.parts||menu.app.command||menu.app.homeFile)&&home.map(id).includes(menu.app.id)&&
          <button data-remove-home onClick={()=>removeShortcut(menu.app)}><CircleMinus size={16}/>{isGroup(menu.app)?'Убрать с главного экрана':'Удалить ярлык'}</button>}
        {menu.app.removable&&<button data-uninstall onClick={()=>{api.uninstall(menu.app.id).catch(()=>notify('Не удалось открыть удаление'));setMenu(null);}}><Trash2 size={16}/>{menu.app.desktopFile?'Удалить файл':'Удалить приложение'}</button>}
        </div></>}
      </ShortcutMenu>
    </div>}
    {!apps.length&&<output>Загрузка приложений…</output>}
    {toast&&<output>{toast}</output>}
    {offerUndo&&<div className="undoHome" role="status" onContextMenu={e=>e.preventDefault()}>
      <span>{removal.message}</span><button data-undo-home onClick={undoRemoval}>Отменить</button>
    </div>}
    {preview&&bar}
  </div>
    {navigation?.gestures&&!moving&&(panel||menu||folder||selection.length>0)&&
      <NavBackBands key={panel+'-'+area+'-'+!!menu+'-'+!!folder} level={navigation.sensitivity} back={()=>navigate('back')}/>}
  </Counts.Provider></Live.Provider>;
}
