const { contextBridge, ipcRenderer } = require('electron');
const invoke = name => (...args) => ipcRenderer.invoke('android-shell:' + name, ...args);
// React can unmount after an uncaught error while the renderer is still responsive.
// Observe only the root's direct children, never the changing tiles below them.
window.addEventListener('DOMContentLoaded',()=>{
  if(!['#desktop','#bar','#preview'].includes(location.hash))return;
  const root=document.getElementById('root');
  const selector=location.hash==='#bar'?'.bar':'.screen';
  let timer,mounted=false;
  const missing=()=>!root?.querySelector(selector);
  const check=()=>{
    clearTimeout(timer);
    if(!missing()){mounted=true;return;}
    timer=setTimeout(()=>{if(missing())ipcRenderer.send('android-shell:empty-surface')},mounted?900:8000);
  };
  const observer=new MutationObserver(check);
  if(root)observer.observe(root,{childList:true});
  check();
  window.addEventListener('pagehide',()=>{observer.disconnect();clearTimeout(timer)},{once:true});
},{once:true});
let fileActivity=null;
const fileListeners=new Set();
ipcRenderer.on('file-activity',(_,state)=>{
  fileActivity=state;
  for(const cb of fileListeners)cb(state);
});
let recording=null;
const captureListeners=new Set();
ipcRenderer.on('record-state',(_,state)=>{
  recording=state&&{...state,since:performance.now()};
  for(const cb of captureListeners)cb(recording);
});
let focusState;
const focusListeners=new Set();
ipcRenderer.on('focus-mode',(_,state)=>{focusState=state;for(const cb of focusListeners)cb(state)});
contextBridge.exposeInMainWorld('androidShell', {
  initialLocale:()=>ipcRenderer.invoke('ui-locale-read'),
  setLocale:code=>ipcRenderer.invoke('ui-locale-set',code),
  localeMode:()=>ipcRenderer.invoke('ui-locale-mode'),
  windowsLanguages:()=>ipcRenderer.invoke('ui-windows-languages'),
  systemKeyboard:()=>ipcRenderer.invoke('ui-system-keyboard'),
  onLocale:cb=>{const handler=(_,code)=>cb(code);ipcRenderer.on('ui-locale',handler);return ()=>ipcRenderer.removeListener('ui-locale',handler)},
  files:invoke('tablet-files'),
  fileActivity:invoke('file-activity'),
  onFileActivity:cb=>{fileListeners.add(cb);cb(fileActivity);return ()=>fileListeners.delete(cb)},
  chooseHomeFiles:kind=>ipcRenderer.invoke('android-shell:home-file','pick',kind),
  transferHomeFiles:(action,items)=>['copy','share'].includes(action)?ipcRenderer.invoke('android-shell:home-file',action,items):null,
  openHomeFile:(item,action='open')=>['open','runas','open-with','trash'].includes(action)
    ?ipcRenderer.invoke('android-shell:home-file',action,item):null,
  onFileChange:(list,apply)=>{
    const receive=async(_,id)=>{
      let ok=false;
      try{
        const patches=await ipcRenderer.invoke('tablet-file-changes',id,list());
        if(patches)ok=apply(patches);
      }catch{}
      ipcRenderer.send('tablet-file-changes-done',id,ok);
    };
    ipcRenderer.on('tablet-file-changed',receive);
    return ()=>ipcRenderer.removeListener('tablet-file-changed',receive);
  },
  onFilePin:callback=>{
    const receive=(_,id,item)=>{
      let result='unavailable';
      try{result=callback(item)}catch{}
      ipcRenderer.send('tablet-pin-answer',id,result);
    };
    ipcRenderer.on('tablet-file-pin',receive);
    return ()=>ipcRenderer.removeListener('tablet-file-pin',receive);
  },
  onHomeFileDrop:callback=>{
    const target=e=>e.isTrusted&&e.dataTransfer?.types.includes('Files')&&e.target.closest?.('.desktop[data-file-drop]');
    const over=e=>{if(target(e)){e.preventDefault();e.dataTransfer.dropEffect='link'}};
    const drop=e=>{
      if(!target(e))return;
      e.preventDefault();
      const at=e.target.closest('[data-cell]')?.dataset.cell;
      const paths=Array.from(e.dataTransfer.files,f=>require('electron').webUtils.getPathForFile(f));
      ipcRenderer.invoke('android-shell:home-file','drop',paths)
        .then(result=>callback(result,at==null?-1:Number(at))).catch(()=>callback(null,-1));
    };
    document.addEventListener('dragover',over);document.addEventListener('drop',drop);
    return ()=>{document.removeEventListener('dragover',over);document.removeEventListener('drop',drop)};
  },
  windowsWalls:invoke('windows-walls'),
  recordControl:invoke('record-control'),
  onRecording:cb=>{captureListeners.add(cb);cb(recording);return ()=>captureListeners.delete(cb)},
  focusCommand:invoke('focus-command'),
  onFocusMode:cb=>{focusListeners.add(cb);if(focusState)cb(focusState);return ()=>focusListeners.delete(cb)},
  spelling:invoke('spelling'),clipboardHistory:invoke('clipboard-history'),fieldEdit:invoke('field-edit'),externalKeys:invoke('external-keys'),keyLayout:invoke('key-layout'),getApps: invoke('get-apps'), getOsState: invoke('get-os-state'),
  toggleComfort:invoke('comfort-toggle'),
  onTunIndicator:callback=>{
    const listener=(_,on)=>callback(on===true);
    ipcRenderer.on('tun-indicator',listener);
    return ()=>ipcRenderer.removeListener('tun-indicator',listener);
  },
  onNotificationsChanged:callback=>{
    const listener=()=>callback();
    ipcRenderer.on('notifications-changed',listener);
    return ()=>ipcRenderer.removeListener('notifications-changed',listener);
  },
  onComfort:callback=>{ipcRenderer.on('comfort-status',(_,value)=>callback(value))},
  onClockFormat:callback=>{ipcRenderer.on('clock-format',(_,value)=>callback(value))},
  projection:invoke('projection'),dateTime:invoke('date-time'),
  peripherals:invoke('peripherals'),networkUsage:invoke('network-usage'),pointerSettings:invoke('pointer-settings'),media:invoke('media'),quickState:invoke('quick-state'),controls: invoke('controls'), connections:invoke('connections'),vpn:invoke('vpn'),displays:invoke('displays'),audioSettings:invoke('audio-settings'),energy:invoke('energy'),deviceCare:invoke('device-care'),
  multiWindow:invoke('multi-window'),edge:invoke('edge'),shade: invoke('shade'), notifications: invoke('notifications'), noticeRepeat:invoke('notice-repeat'),
  screenshot: invoke('screenshot'), snip: invoke('snip'),
  dockFolder:invoke('dock-folder'),
  appAction:invoke('app-action'),favoriteMenu:invoke('favorite-menu'),favoriteAction:invoke('favorite-action'),moveFavorite:invoke('move-favorite'),
  actionDrag:(phase,id,key,x,y)=>ipcRenderer.send('android-shell:action-drag',phase,id,key,x,y),
  folderHome:(phase,folder,key,x,y)=>ipcRenderer.send('android-shell:folder-home',phase,folder,key,x,y),
  dockHome:(phase,key,x,y)=>ipcRenderer.send('android-shell:dock-home',phase,key,x,y),
  homePlaced:(token,ok)=>ipcRenderer.send('android-shell:home-placed',token,ok),
  dockDrag:(phase,key,x,y)=>ipcRenderer.send('android-shell:dock-drag',phase,key,x,y),
  dockGesture:action=>ipcRenderer.send('android-shell:dock-gesture',action),
  dockContact:down=>ipcRenderer.send('android-shell:dock-contact',down),
  navigationBounds:rect=>ipcRenderer.send('android-shell:navigation-bounds',rect),
  dockBounds:slots=>ipcRenderer.send('android-shell:dock-bounds',slots),
  previewFavorite:(items,combine,before)=>ipcRenderer.send('android-shell:dock-preview',items,combine,before),
  refreshDock: invoke('dock'), setFavorites: invoke('favorites'),
  pairSaved:invoke('pair-saved'),windowMode:invoke('window-mode'),closeWindows: invoke('close-windows'),setTheme:invoke('theme'),getTheme:invoke('read-theme'),
  workspace:invoke('workspace'),getWindows: invoke('windows'), focusWindow: invoke('focus'),
  previews: invoke('previews'),
  uninstall: invoke('uninstall'),
  action: invoke('action'), launchApp: invoke('launch-app'),
  preferences:invoke('preferences'),closePreferences:invoke('preferences-close'),
  openSettings: invoke('open-settings'), exit: invoke('exit'),
  shutdown: invoke('shutdown'),
  onTouchTiming(callback){
    ipcRenderer.on('touch-timing',(_,value)=>callback(value));
  },
  listen(callback) {
    const handler = (_, value) => callback(value);
    ipcRenderer.on('dex', handler);
    return () => ipcRenderer.removeListener('dex', handler);
  }
});
