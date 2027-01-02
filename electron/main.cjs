const { app, BrowserWindow, ipcMain, shell, screen, desktopCapturer, globalShortcut } = require('electron');
// Installed builds open the tablet interface from the Start menu directly.
if(app.isPackaged&&!process.argv.includes('--windowed')&&!process.argv.includes('--android-shell')){
  process.argv.push('--android-shell');
}
const path = require('node:path');
const { execFile,spawn } = require('node:child_process');
const { replaceApps, launchApp,findApp } = require('./appCatalog.cjs');
const discover=require('./discover.cjs');
const { getOsState } = require('./osState.cjs');
const windowed = process.argv.includes('--windowed');
const fs=require('node:fs');
// An isolated, hidden windowed run is used by the packaged smoke test.
const smokeProfile=process.argv.includes('--windowed')&&process.argv.includes('--smoke-test')&&process.env.GALAXY_SMOKE_PROFILE;
const smoke=typeof smokeProfile==='string'&&path.isAbsolute(smokeProfile)&&
  path.dirname(path.resolve(smokeProfile))===path.resolve(require('node:os').tmpdir())&&
  path.basename(smokeProfile).startsWith('galaxy-smoke-')&&fs.existsSync(smokeProfile);
if(smoke)app.setPath('userData',smokeProfile);
require('./locale-store.cjs')({app,ipcMain,BrowserWindow});
const hostDir=path.join(process.env.LOCALAPPDATA||app.getPath('userData'),'GalaxyShell');
const login=process.argv.find(a=>/^--login-shell=[a-f0-9]{32}$/.test(a))?.split('=')[1];
let dockHomeActive=null,readyPanel=false,shown=false,reported=false;
function shellLog(reason){
  try{fs.appendFileSync(path.join(hostDir,'shell.log'),new Date().toISOString()+' Android '+reason+'\n');}catch{}
}
let checking=false,closing=false;
const surfaces=require('./surfaces.cjs');
async function loginReady(){
  if(!login||!readyPanel||!shown||!catalog?.length||reported||checking||closing)return;
  checking=true;
  const primary=bar;
  const state=await surfaces.check(desktop,primary,multiWindow.read().gestures).catch(()=>null);
  checking=false;
  if(reported||closing)return;
  if(!state||primary!==bar||!readyPanel){
    presentBar();
    setTimeout(loginReady,150).unref();
    return;
  }
  try{
    shellLog('Ready '+state+' pid '+process.pid);
    const continuing=process.argv.includes('--continue-settings');
    if(continuing)fs.writeFileSync(request,'settings',{flag:'wx'});
    fs.writeFileSync(path.join(hostDir,login+'.ready'),String(process.pid),{flag:'wx'});
    reported=true;presentBar();
    // The independent shell host watches this heartbeat even if Electron hangs.
    const heartbeat=path.join(hostDir,login+'.heartbeat');
    let beatPending=false;
    const beat=()=>{
      if(beatPending||closing)return;
      beatPending=true;
      fs.writeFile(heartbeat,String(Date.now()),()=>{beatPending=false;});
    };
    beat();
    const beatTimer=setInterval(beat,5000);
    beatTimer.unref();
    app.once('will-quit',()=>{clearInterval(beatTimer);fs.rm(heartbeat,{force:true},()=>{});});
    const cancel=path.join(hostDir,login+'.ready.cancel');
    const stop=()=>{if(fs.existsSync(cancel)){shellLog('switch cancelled');app.quit();}};
    fs.watchFile(cancel,{interval:500,persistent:false},stop);
    app.once('will-quit',()=>fs.unwatchFile(cancel,stop));
    stop();
    if(continuing&&!closing)resumeSettingsHost().catch(()=>shellLog('Settings host retained during refresh'));
  }catch{app.quit();}
}
const settings = {
  orientation:'display',saver:'batterysaver',quiet:'notifications',secondDisplay:'display',
  vpn:'network-vpn',vpnWindows:'network-vpn',project:'project',optionalFeatures:'optionalfeatures',typing:'typing',languageInput:'regionlanguage',soundMixer:'apps-volume',
  wifi: 'network-wifi', bluetooth: 'bluetooth', airplane: 'network-airplanemode',
  dark: 'colors', nightLight: 'nightlight', sound: 'sound',
  display:'display', notifications:'notifications', battery:'powersleep', system:'',
  devices:'connecteddevices',printers:'printers',camera:'camera',usb:'usb', hotspot:'network-mobilehotspot', network:'network-status',dataUsage:'datausage',ethernet:'network-ethernet',
  webcam:'privacy-webcam', microphone:'privacy-microphone', location:'privacy-location', privacy:'privacy', focus:'quiethours',
  pointerStyle:'easeofaccess-mousepointer',touchpad:'devices-touchpad',mouse:'mousetouchpad', accessibility:'easeofaccess', colors:'colors',
  storage:'storagesense', date:'dateandtime', updates:'windowsupdate',
  personalization:'personalization-background', accounts:'yourinfo', apps:'appsfeatures',
  emailAccounts:'emailandaccounts',workAccount:'workplace',signIn:'signinoptions',otherUsers:'otherusers',syncAccount:'sync',
  activeHours:'windowsupdate-activehours',updateOptions:'windowsupdate-options',optionalUpdates:'windowsupdate-optionalupdates',
  updateHistory:'windowsupdate-history',restartOptions:'windowsupdate-restartoptions',delivery:'delivery-optimization'
};
let desktop, bar;
const storedKeys=require('./key-layout.cjs')(path.join(app.getPath('userData'),'key-layout.json'));
function keyLayout(name,value){
  const result=storedKeys(name,value);
  if(result&&name==='auto'){
    if(!result.auto)externalKeys.hide();
    guardRequests.read('typing:'+Number(result.auto),()=>false);
    for(const win of BrowserWindow.getAllWindows()){
      if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('dex',{keyAuto:result.auto});
    }
    preferences.keyAuto(result.auto);fileManager.keyAuto(result.auto);
  }
  return result;
}
// Chromium performs the requested action on the focused field. No clipboard
// content is passed back to the keyboard or stored in the launcher.
ipcMain.handle('android-shell:field-edit',(event,action)=>{
  const wc=event.sender,win=BrowserWindow.fromWebContents(wc);
  if(!win||!win.isVisible()||!win.isFocused()||event.senderFrame!==wc.mainFrame||
     !wc.getURL().startsWith('file:')||!['copy','cut','paste'].includes(action))return false;
  wc[action]();return true;
});
ipcMain.handle('android-shell:clipboard-history',(event,action,id)=>{
  const wc=event.sender,win=BrowserWindow.fromWebContents(wc);
  if(!win||!win.isVisible()||!win.isFocused()||event.senderFrame!==wc.mainFrame||
     !wc.getURL().startsWith('file:'))return null;
  return require('./clipboard-history.cjs')(action,id);
});
ipcMain.handle('android-shell:spelling',(event,word,lang)=>{
  const wc=event.sender,win=BrowserWindow.fromWebContents(wc);
  if(!win||!win.isVisible()||!win.isFocused()||event.senderFrame!==wc.mainFrame||
     !wc.getURL().startsWith('file:'))return null;
  return require('./spelling.cjs')(word,lang);
});
ipcMain.handle('android-shell:key-layout',(_,name,value)=>keyLayout(name,value));
let storedTheme=null,chosenTheme=null,themeQueue=Promise.resolve();
const recorder=require('./recorder.cjs')({
  light:()=>(chosenTheme||storedTheme)==='light',
  changed:state=>{
    for(const win of BrowserWindow.getAllWindows()){
      if(!win.isDestroyed()&&!win.webContents.isDestroyed()&&(win===desktop||win.webContents.getURL().endsWith('#shade')))
        win.webContents.send('record-state',state);
    }
  }
});
ipcMain.handle('android-shell:record-control',(event,token,action)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||event.senderFrame!==event.sender.mainFrame||!win.isVisible()||!win.isFocused()||
    (win!==desktop&&(!shade.ownsOpen(win)||!['quick','expanded','notifications'].includes(win.kind))))return false;
  return recorder.command(token,action);
});
ipcMain.handle('android-shell:read-theme',(event,value)=>{
  if(event.sender===desktop?.webContents&&['light','dark'].includes(value))storedTheme=value;
  return chosenTheme;
});
ipcMain.handle('android-shell:theme',(event,value)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||(win!==desktop&&!shade.ownsOpen(win))||!['light','dark'].includes(value))return false;
  return applyTheme(value);
});
const darkSchedule=require('./theme-clock.cjs').create(path.join(app.getPath('userData'),'dark-schedule.json'),{
  apply:async mode=>{
    const ok=await applyTheme(mode,true);
    if(!ok&&!closing)dockNotice('Тема оболочки изменена. Windows не применила тему.');
    return ok;
  },
  locate:()=>new Promise(resolve=>{
    execFile(path.join(__dirname,'../native/SunLocation.exe'),['once'],{windowsHide:true,timeout:14000,maxBuffer:4096},
      (err,out)=>{try{resolve(err?null:JSON.parse(out))}catch{resolve(null)}});
  })
});
const comfort=require('./comfort.cjs').create(path.join(app.getPath('userData'),'comfort.json'),{
  notify:data=>{
    for(const win of BrowserWindow.getAllWindows()){
      if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('comfort-status',data);
    }
    preferences.comfort();
  }
});
ipcMain.handle('android-shell:comfort-toggle',async(event)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||(win!==desktop&&!shade.ownsOpen(win))||event.senderFrame!==event.sender.mainFrame)return null;
  return await comfort.change('toggle')?comfort.status():null;
});
function applyTheme(value,scheduled=false){
  if(!['light','dark'].includes(value))return false;
  if(!scheduled)darkSchedule.manual(value);
  chosenTheme=value;
  preferences.theme(value);fileManager.theme(value);
  guardRequests.read('poptheme:'+value,()=>false);
  require('electron').nativeTheme.themeSource=value;
  for(const target of BrowserWindow.getAllWindows()){
    if(!target.isDestroyed())target.webContents.send('dex',{theme:value});
  }
  // Only an explicit selection or an enabled schedule may change Windows.
  themeQueue=themeQueue.then(()=>value!==chosenTheme||new Promise(done=>{
    execFile(path.join(__dirname,'../native/Theme.exe'),[value],{windowsHide:true,timeout:8000},
      err=>done(!err));
  }));
  return themeQueue;
}
let focusIds = new Set();
const icons = new Map();
async function icon(file) {
  if (!file || !/^[A-Z]:\\/i.test(file)) return null;
  if(!icons.has(file)&&icons.size>=512)icons.delete(icons.keys().next().value);
  if (!icons.has(file)) icons.set(file, app.getFileIcon(file,{size:'large'})
    .then(img => img.isEmpty()?null:img.toDataURL()).catch(()=>null));
  return icons.get(file);
}
function native(action, id='') {
  return new Promise(resolve => execFile(path.join(__dirname,'../native/WindowSwitch.exe'),
    [action,String(process.pid),...(Array.isArray(id)?id:[id])],{windowsHide:true,timeout:5500,maxBuffer:16777216,encoding:'utf8'},(err,stdout)=>{
      if (action !== 'list'&&action!=='close-list') return resolve(!err);
      try {if(!err)return resolve(JSON.parse(stdout));}catch{}
      resolve(Object.assign([],{failed:true}));
    }));
}
const panels=new Map();
const shade=require('./shade.cjs');
shade.onReturn((panel,origin)=>native('return',[panel,origin]));
const guardRequests=require('./guard-requests.cjs');
const {createSaver,createRestorer}=require('./saved-pairs.cjs');
const {splitIndex,resumeSplit}=require('../src/recentSplits.mjs');
const {localSetting,quickTarget}=require('../src/settingsRoutes.mjs');
const {decodePair}=require('../src/appPairs.mjs');
const {badgeKeys}=require('../src/badgeKeys.mjs');
const {decodeAction}=require('../src/actionShortcuts.mjs');
const recent=require('./recent.cjs');
const motions=require('./motions.cjs')(path.join(app.getPath('userData'),'motions.json'),control);
function updateHeaderDelay(timing){
  const ms=timing.hold==='custom'?timing.custom:timing.hold;
  guardRequests.read('headerdelay:'+ms,()=>false);
}
const touchTiming=require('./touch-timing.cjs')(path.join(app.getPath('userData'),'touch-timing.json'),value=>{
  updateHeaderDelay(value);fileManager.timingChanged();
  for(const win of BrowserWindow.getAllWindows()){
    if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('touch-timing',value);
  }
});
const focusMode=require('./focus-mode.cjs').create(path.join(app.getPath('userData'),'focus-mode.json'),{
  notify(state,finished){
    for(const win of BrowserWindow.getAllWindows())
      if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('focus-mode',state);
    preferences.focusMode(state,finished);
    if(finished&&!closing)dockNotice('Сеанс фокусировки завершён');
  }
});
ipcMain.handle('android-shell:focus-command',(event,cmd)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||(win!==desktop&&!shade.ownsOpen(win))||event.senderFrame!==event.sender.mainFrame)return null;
  if(!['pause','resume','skip','end'].includes(cmd?.op))return null;
  return focusMode.run(cmd);
});
const clockFormat=require('./clock.cjs').formatStore(path.join(app.getPath('userData'),'clock.json'),value=>{
  for(const win of BrowserWindow.getAllWindows()){
    if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('clock-format',value);
  }
});
app.on('web-contents-created',(_,contents)=>{
  contents.on('did-finish-load',()=>{
    if(!contents.isDestroyed()){
      contents.send('touch-timing',touchTiming.read());
      contents.send('clock-format',clockFormat().h24);
      contents.send('comfort-status',comfort.status());
      contents.send('focus-mode',focusMode.read());
      if(contents===desktop?.webContents||contents.getURL().endsWith('#shade')){
        contents.send('record-state',recorder.status());
        contents.send('file-activity',fileActivity.status());
      }
    }
  });
});
const favorites=require('./dock.cjs')(path.join(app.getPath('userData'),'favorites.json'),path.join(app.getPath('userData'),'recent-apps.json'));
const multiWindow=require('./multi-window.cjs')(path.join(app.getPath('userData'),'multi-window.json'));
const edgePrefs=require('./edge-prefs.cjs')(path.join(app.getPath('userData'),'edge.json'),()=>{
  const ids=[...new Set(favorites.list().flatMap(w=>w.members||[w.baseKey||w.appKey]))].slice(0,10);
  return ids.length?ids:['files','settings','calc'];
},key=>{const tile=favorites.tile(key);return !!tile&&!tile.missing;});
const {systemKey,createActivator}=require('./activate.cjs');
const appSystem=w=>preferences.owns(w)?'settings':fileManager.owns(w)?'files':
  systemKey(w)==='files'?'windows:explorer':systemKey(w);
const windowKey=w=>favorites.key(appSystem(w),w);
const browsers=require('./browser-split.cjs')(findApp);
const browserSplit={...browsers,
  supports:a=>a?.id==='files'||browsers.supports(a),
  known:id=>id==='files'?!!findApp(id):browsers.known(id),
  open:id=>id==='files'?fileManager.another():browsers.open(id)
};
function targets(){
  return [desktop,...panels.values()].filter(w=>w&&!w.isDestroyed());
}
const planDesk=require('./desk-limit.cjs');
const {windowToken}=require('./desk-session.cjs');
const deskSession=require('./desk-session.cjs')({
  file:path.join(app.getPath('userData'),'desk-session.json'),key:windowKey,find:findApp,
  report:error=>shellLog('desk session '+error+' failed')
});
const workspaces=require('./workspaces.cjs')({memory:deskSession,announce:desk=>{
  for(const w of BrowserWindow.getAllWindows())if(w===desktop||shade.ownsOpen(w))w.webContents.send('dex',{workspace:desk});
}});
const pinWindows=require('./pin-windows.cjs')({favorites,windowKey,workspaces,recent});
// A failed inventory must never clear remembered assignments.
let scan=0,applied=0,latestRows=[];
async function deskRows(){
  const ticket=++scan;
  const rows=await guardRequests.read('list',()=>native('list'));
  if(!Array.isArray(rows)||rows.failed)return null;
  if(ticket>applied&&!closing){
    applied=ticket;latestRows=rows;workspaces.sync(rows);
  }
  return latestRows;
}
// A non-activating dock tap can still cause an early desktop focus
// notification on Windows. Preserve the origin until the gesture resolves.
let lastExternal='',forgetOrigin;
let currentWindow='',running=new Set(),runningTimer,runningRevision=0;
function updateRunning(active=''){
  if(closing)return;
  const revision=++runningRevision;
  currentWindow=active;
  clearTimeout(runningTimer);
  runningTimer=setTimeout(async()=>{
    const windows=await deskRows();
    if(!windows||closing||revision!==runningRevision)return;
    const next=new Map(windows.map(w=>[w.id,windowKey(w)]));
    if(active&&currentWindow===active){
      workspaces.foreground(active,next.get(active));
      const appKey=next.get(active);
        if(!appKey&&catalog)discover.observe(windows.find(w=>w.id===active)?.file);
      if(appKey&&appKey!==activeApp&&desktop&&!desktop.isDestroyed())
        desktop.webContents.send('dex',{foregroundApp:appKey});
      if(workspaces.active&&workspaces.desk(active)===workspaces.active){
        arrangeDeskWindow(active,true);
        const local=recent.order(windows).filter(w=>workspaces.desk(w.id)===workspaces.active&&!w.minimized);
        if(local.length>5&&local[0].id===active){
          const desk=workspaces.active;
          const layouts=await guardRequests.read('splits',()=>windowed?[]:null);
          if(closing||revision!==runningRevision||currentWindow!==active||windows!==latestRows)return;
          if(Array.isArray(layouts)&&desk===workspaces.active&&local.every(w=>workspaces.desk(w.id)===desk)){
            const {park}=planDesk(local,windowKey,layouts);
            if(park.length)native('park',[active,...park]);
          }
        }
      }
    }
    running=new Set(next.values());
    const front=windows.find(w=>w.id===currentWindow&&!w.minimized);
    updateDock(front?next.get(front.id)||'':'',front?.id||'');
  },90);
}
let activeApp='',activeDockId='';
const minimizedPins=new Map();
const dockDelivery=require('./dock-delivery.cjs');
function updateDock(active=activeApp,foreground=activeDockId){
  activeApp=active;
  activeDockId=foreground;
  const pins=favorites.list();
  for(const key of minimizedPins.keys())if(!pins.some(a=>a.appKey===key))minimizedPins.delete(key);
  const views=pinWindows.view(latestRows,pins);
  const dock=pins.map(a=>{
    const v=views.get(a.appKey);
    const live=v?.multiple?v.selected?.id===foreground&&!!foreground:(a.baseKey||a.appKey)===active;
    return {...a,minimizeId:active&&live?foreground:undefined,
      ...(v?.multiple?{windowTitle:v.selected?.title||'',slotNumber:v.number}:{}),
      running:a.members?a.members.some(k=>running.has(k)):v?.multiple?!!v.selected:running.has(a.baseKey||a.appKey),
      active:a.members?a.members.includes(active):live};
  });
  for(const win of targets())dockDelivery.deliver(win.webContents,dock);
}
ipcMain.handle('android-shell:favorites',(event,ids,copy)=>{
  if(event.sender!==desktop.webContents||event.senderFrame!==event.sender.mainFrame)return false;
  if(!(copy==null?favorites.set(ids):favorites.insertCopy(ids,copy)))return false;
  updateDock();return true;
});
function dockSender(event){
  const win=BrowserWindow.fromWebContents(event.sender);
  return win&&panels.get(win.displayId)===win?win:null;
}
ipcMain.handle('android-shell:move-favorite',(event,from,to)=>{
  if(!dockSender(event)||!favorites.has(from)||!favorites.has(to)||from===to)return false;
  const keys=favorites.list().map(w=>w.appKey);
  const index=keys.indexOf(to);
  keys.splice(keys.indexOf(from),1);keys.splice(index,0,from);
  shade.dismissMenu?.(dockSender(event).displayId,from);
  if(!favorites.set(keys))return false;
  updateDock();return true;
});
ipcMain.handle('android-shell:favorite-menu',async(event,id,x)=>{
  const win=dockSender(event);
  if(!win||!Number.isFinite(x)||!favorites.has(id))return;
  const row=favorites.list().find(a=>a.appKey===id);
  if(!row)return;
  const entry=findApp(row.baseKey||id);
  const item=pinWindows.menu({...row,hasDetails:!!entry,fromHome:!!win.onDesktop&&win===bar,holding:dockHome.hold(win,id)||dockDrop.hold(win,id),removable:entry?.canRemove===true,running:running.has(row.baseKey||id)},latestRows);
  const caller=win.onDesktop?null:currentWindow;
  if(row.members){
    shade.favorite(win.displayId,{...item,removable:false,running:false,canSplit:favorites.list().length-1+row.members.filter(k=>!favorites.has(k)).length<=10},x,caller);
    return;
  }
  shade.favorite(win.displayId,item,x,caller);
  // Refresh even when the timer has not noticed a launch or exit yet.
  const windows=await guardRequests.read('list',()=>native('list'));
  if(win.isDestroyed()||!Array.isArray(windows)||windows.failed)return;
  const fresh=pinWindows.menu(item,windows);
  if(fresh.running!==item.running||!pinWindows.same(item.selectedWindow,fresh.selectedWindow)&&fresh.running||
     JSON.stringify(item.choices)!==JSON.stringify(fresh.choices))shade.refreshFavorite(win.displayId,item,fresh.running,fresh);
});
ipcMain.handle('android-shell:favorite-action',async(event,id,command)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  const item=shade.selected(win);
  if(!item||item.appKey!==id||!favorites.has(id)||win.confirmingRemoval||win.caller?.pending)return false;
  return favoriteCommand(event,win,item,command,()=>favorites.has(id));
});
async function favoriteCommand(event,win,item,command,present,folder=null){
  const member=!!folder;
  const id=item.appKey;
  if(command?.action==='place-window'){
    if(event.senderFrame!==event.sender.mainFrame||!win.isFocused()||closing)return false;
    const target=pinWindows.placement(item,command);
    if(!target)return false;
    const rows=await deskRows();
    if(closing||win.isDestroyed()||!win.isFocused()||!present()||shade.selected(win)!==(folder||item))return false;
    const w=rows?.find(r=>pinWindows.same(r,target)&&windowKey(r)===(item.baseKey||id));
    const token=w&&windowToken(w);
    if(!token){
      await shade.hideFavorite(win,true);
      dockNotice(w||!rows?'Не удалось проверить окно':'Выбранное окно уже закрыто');
      return false;
    }
    const caller=rows.find(r=>r.id===win.caller?.id);
    const fromHome=!!(folder||item).fromHome;
    shade.hideFavorite(win);
    restorePair.cancel();pairs.cancel();
    if(command.zone==='popup'){
      const ok=await placePopup(w.id);
      if(!ok)dockNotice('Не удалось открыть всплывающее окно');
      return ok;
    }
    showDesktop({splitFrom:w.id,splitSide:command.zone,splitBinding:{token,
      back:!fromHome&&caller&&windowToken(caller)?{id:caller.id,token:windowToken(caller)}:null}});
    return true;
  }
  if(command?.action==='close-window'||command==='close'){
    // A row action is bound to the instance shown when the menu opened.
    // Never fall back to the currently active window of that application.
    const target=command==='close'?(item.running&&item.selectedWindow):item.choices?.find(row=>pinWindows.same(row,command));
    if(!target)return false;
    if(!target.instance){
      shade.hideFavorite(win,true);dockNotice('Не удалось подтвердить, какое окно закрыть');return false;
    }
    // The handoff can take time, so re-read the identity only after it completes.
    await shade.hideFavorite(win,true);
    const rows=await guardRequests.read('list',()=>native('list'));
    if(win.isDestroyed()||!present())return false;
    if(!Array.isArray(rows)||rows.failed){dockNotice('Не удалось проверить открытые окна');return false;}
    const live=rows.find(row=>pinWindows.same(row,target)&&windowKey(row)===(item.baseKey||id));
    if(!live){
      if(member)dockNotice('Выбранное окно уже закрыто');
      return false;
    }
    if(!await native('close',live.id)){
      dockNotice('Не удалось закрыть окно');return false;
    }
    setTimeout(()=>updateRunning(currentWindow),350);return true;
  }
  if(command?.action==='window'||command?.action==='pin-window'){
    const rows=await deskRows();
    if(!rows||win.isDestroyed()||!present()||shade.selected(win)!==(folder||item))return false;
    const pin=command.action==='pin-window';
    const row=member?rows.find(w=>pinWindows.same(w,command)&&windowKey(w)===id):pinWindows.choose(item,command,rows,pin);
    shade.hideFavorite(win,pin||!row);
    if(!row){dockNotice(pin?'Не удалось закрепить окно':'Окно уже закрыто');return false;}
    if(pin){updateDock();return true;}
    restorePair.cancel();pairs.cancel();
    return focusLive(row.id);
  }
  if(command==='details'&&item.hasDetails){
    const appId=item.baseKey||id;
    if(event.senderFrame!==event.sender.mainFrame||!findApp(appId))return false;
    await shade.hideFavorite(win,true);
    const shown=await preferences.reveal({appId}).catch(()=>false);
    if(!shown)dockNotice('Не удалось открыть сведения о приложении');
    return shown;
  }
  if(command==='uninstall'&&item.removable){
    if(event.senderFrame!==event.sender.mainFrame||win.isDestroyed()||!win.isVisible())return false;
    win.confirmingRemoval=true;
    try{return await confirmUninstall(win,findApp(item.baseKey||id));}
    finally{win.confirmingRemoval=false;shade.hideFavorite(win);}
  }
  if(member)return false;
  shade.hideFavorite(win,true);
  if(command==='unpin'){
    if(!favorites.unpin(id)){
      dockNotice('Не удалось сохранить избранное');return false;
    }
    updateDock();return true;
  }
  return false;
}
// A folder holds focus while a finger moves. Keep the source window in the
// main process and bind it to just this opening of the folder.
const folderOrigins=new WeakMap(),folderMenus=new WeakMap();
let folderTicket=0;
ipcMain.handle('android-shell:dock-folder',async(event,action,id,data,counts)=>{
  if(event.senderFrame!==event.sender.mainFrame)return false;
  const panel=dockSender(event),owner=BrowserWindow.fromWebContents(event.sender);
  const popup=shade.selected(owner);
  if(action==='pin'||action==='include'){
    if(event.sender!==desktop.webContents)return false;
  }else if(action==='combine'){
    if(!panel||!favorites.has(id)||!favorites.has(data))return false;
    shade.dismissMenu?.(panel.displayId,data);
  }else{
    const row=favorites.list().find(r=>r.appKey===id&&r.members);
    if(!row)return false;
    if(action==='open'){
      if(!panel||!Number.isFinite(data))return false;
      const allowed=badgeKeys(row);
      const visible=Array.isArray(counts)?counts.filter(p=>Array.isArray(p)&&allowed.has(p[0])&&Number.isInteger(p[1])&&p[1]>0):[];
      const item={...row,browse:true,counts:visible,fromHome:!!panel.onDesktop};
      if(!panel.onDesktop){
        const first=await frontOfDock(panel);
        if(first){
          const [windows,partner]=await Promise.all([deskRows(),splitPartner(first)]);
          const origin=windows?.find(w=>w.id===first);
          if(panel.isDestroyed()||panel.onDesktop||!favorites.has(id)||await frontOfDock(panel)!==first)return false;
          if(origin&&!origin.minimized){
            folderOrigins.set(item,{first,instance:origin.instance,partner,win:panel});
            item.placeWindow=true;item.splitAxis=partner?.axis;
          }
        }
      }
      shade.favorite(panel.displayId,item,data,folderOrigins.get(item)?.first);
      return true;
    }
    if(!popup||popup.appKey!==id)return false;
    if(action==='inspect-member'||action==='member-action'){
      const key=data?.key;
      if(!popup.browse||popup.design||!owner.isFocused()||owner.confirmingRemoval||owner.caller?.pending||
        !row.members.includes(key)||!findApp(key))return false;
      const present=()=>favorites.list().some(r=>r.appKey===id&&r.members?.includes(key))&&!!findApp(key);
      if(action==='inspect-member'){
        const request={ticket:++folderTicket};
        folderMenus.set(popup,request);
        const rows=await deskRows();
        if(owner.isDestroyed()||!owner.isFocused()||shade.selected(owner)!==popup||folderMenus.get(popup)!==request||!present())return false;
        const entry=findApp(key);
        request.item=pinWindows.menu({appKey:key,name:entry.name,hasDetails:true,removable:entry.canRemove===true},rows||[],true);
        return {...request.item,ticket:request.ticket};
      }
      const request=folderMenus.get(popup),cmd=data.command,entry=request?.item;
      if(!entry||entry.appKey!==key||request.ticket!==data.ticket)return false;
      if(cmd==='uninstall'&&(!entry.removable||findApp(key)?.canRemove!==true))return false;
      if(cmd==='close'&&(!entry.running||entry.choices.length))return false;
      if(!pinWindows.placement(entry,cmd)&&!['details','uninstall','close'].includes(cmd)&&
         (!['window','close-window'].includes(cmd?.action)||!entry.choices.some(w=>pinWindows.same(w,cmd))))return false;
      folderMenus.delete(popup);
      return favoriteCommand(event,owner,entry,cmd,present,popup);
    }
    if(action==='design'&&!popup.browse){
      shade.favorite(owner.displayId,{...row,browse:true,design:true,fromHome:popup.fromHome},0);
      return true;
    }
    if(popup.design){
      // Only change appearance. Never put back a shortcut removed while editing.
      if(action!=='update'||!data||typeof data.name!=='string')return false;
      data={name:data.name,color:data.color,members:row.members};
    }
    if(action==='place'){
      const origin=folderOrigins.get(popup);
      const key=data?.key;
      if(!origin||!popup.browse||!owner.isFocused()||origin.win.isDestroyed()||
         !row.members.includes(key)||!findApp(key))return false;
      const {width,height}=owner.getContentBounds();
      const zone=folderZone(data.x,data.y,width,height);
      if(zone==='cancel'||zone!==data.zone)return false;
      const {first,instance,partner,win}=origin;
      const windows=await deskRows();
      if(!favorites.list().some(f=>f.appKey===id&&f.members?.includes(key))||!findApp(key))return false;
      if(!windows?.some(w=>w.id===first&&w.instance===instance&&!w.minimized)||
         shade.selected(owner)!==popup||!owner.isFocused()||!folderOrigins.delete(popup))return false;
      // The native handoff checks that the flyout still owns the foreground.
      const returned=await native('return',[String(owner.getNativeWindowHandle().readBigUInt64LE()),first]);
      if(shade.selected(owner)===popup)shade.hideFavorite(owner);
      if(!returned||win.isDestroyed()||await frontOfDock(win)!==first){
        dockNotice('Окно больше не активно');return false;
      }
      restorePair.cancel();
      const ok=await pairs.open(first,key,{zone,win,partner,originInstance:instance});
      if(!ok)dockNotice('Не удалось разместить окно. Выберите другое приложение');
      return ok;
    }
    if(action==='launch'){
      if(!popup.browse||!row.members.includes(data)||!favorites.tile(data))return false;
      shade.hideFavorite(owner);
      if(decodePair(data))return openPair(data);
      if(typeof data==='string'&&data.startsWith('action:'))return activateShortcut(data,owner.displayId);
      restorePair.cancel();pairs.cancel();return activateApp(data);
    }
    if(!['update','extract','unpinMember','split'].includes(action)||(!popup.browse&&action!=='split'))return false;
  }
  if(!favorites.folderEdit(action,id,data))return false;
  if(popup&&action!=='update')shade.hideFavorite(owner,true);
  updateDock();return true;
});
// The dock is a separate topmost window. Keep the pointer captured on
// the desktop and only relay changes of the proposed favorite.
ipcMain.on('android-shell:dock-bounds',(event,slots)=>{
  if(!bar||dockSender(event)!==bar||!desktop||desktop.isDestroyed()||!Array.isArray(slots)||slots.length>10)return;
  bar.favoriteBounds=slots.filter(r=>r&&favorites.has(r.id)&&Number.isFinite(r.left)&&Number.isFinite(r.right));
  desktop.webContents.send('dex',{dockBounds:bar.favoriteBounds});
});
ipcMain.on('android-shell:dock-preview',(event,proposal,combine,before)=>{
  if(event.sender!==desktop.webContents||!bar||bar.isDestroyed())return;
  let dockPreview=null;
  if(Array.isArray(proposal)&&proposal.length&&proposal.length<=10&&proposal.every(id=>typeof id==='string')){
    const items=proposal.map(id=>favorites.tile(id));
    if(items.every(Boolean))dockPreview={before,items:items.map((a,i)=>({...a,appKey:proposal[i],preview:true}))};
  }else if(Array.isArray(proposal?.members)){
    const children=proposal.members.slice(0,9).filter(id=>typeof id==='string').map(id=>favorites.tile(id)).filter(Boolean);
    if(children.length)dockPreview={before,items:[{id:'folder:preview',appKey:'folder:preview',name:'Папка',
      children,members:children.map(a=>a.id),color:proposal.color,preview:true}]};
  }
  bar.webContents.send('dex',{dockPreview,dockCombine:combine&&favorites.has(combine)?combine:null});
});
const taskbar=require('./taskbar.cjs')(path.join(app.getPath('userData'),'taskbar.json'),async(next,prior)=>{
  if(next.auto!==prior.auto){
    const apply=p=>guardRequests.read('taskbar:'+Number(!p.auto),()=>false);
    if(!readyPanel||!await apply(next)){
      if(readyPanel)await apply(prior);
      return false;
    }
  }
  for(const panel of panels.values())if(!panel.isDestroyed())publishTaskbar(panel,next);
  presentBar(next);
  return true;
});
let splitOverlay=null;
function splitPanel(handle){
  let next=null;
  if(handle!=='0'){
    for(const win of panels.values()){
      if(!win.isDestroyed()&&win.getNativeWindowHandle().readBigUInt64LE().toString()===handle){next=win;break}
    }
  }
  if(next===splitOverlay)return;
  const previous=splitOverlay;
  splitOverlay=next;
  const prefs=taskbar.read();
  for(const win of [previous,next])if(win&&!win.isDestroyed())publishTaskbar(win,prefs);
  presentBar(prefs,next);
}
const remotePad=require('./remote-pad.cjs');
const padSession=remotePad.controller(screen,dockNotice);
app.once('before-quit',padSession.stop);
function updatePadAvailability(){
  padSession.stop();
  const screens=screen.getAllDisplays();
  for(const win of panels.values())if(!win.isDestroyed())
    win.webContents.send('dex',{remotePad:remotePad.available(screens,win.displayId)});
}
function publishTaskbar(panel,prefs){
  if(panel===splitOverlay)prefs={...prefs,auto:true};
  panel.visibilityPolicy.configure(prefs.seconds);
  panel.webContents.send('dex',{taskbar:prefs,onDesktop:!!panel.onDesktop,navigation:multiWindow.read(),remotePad:remotePad.available(screen.getAllDisplays(),panel.displayId)});
}
function layout(display) {
  const b=display.bounds;
  const height=Math.round(Math.max(40,Math.min(60,b.height*.042+8)));
  return {x:b.x,y:b.y+b.height-height,width:b.width,height};
}
const externalKeys=require('./external-keys.cjs')({
  layout,frontOfDock,dockSender,dockNotice,readTheme:()=>chosenTheme||storedTheme||'dark',readLayout:()=>keyLayout()
});
function updateBar(){
  externalKeys.hide();
  dockDrop.cancel();dockHome.cancel();folderHome.cancel();
  for(const display of screen.getAllDisplays()){
    const win=panels.get(display.id);
    if(win&&!win.isDestroyed()){win.setBounds(layout(display));shapeNavigation(win)}
    shade.resize(display,layout(display).height);
  }
}
// A transparent Electron window still has a rectangular Windows hit area.
// Limit both painting and input to the navigation controls over applications.
function shapeNavigation(win){
  if(!win||win.isDestroyed()||!win.setShape)return;
  const {navigationShape}=require('./navigation-shape.cjs');
  try{win.setShape(navigationShape(win.getBounds(),win.navigationBounds,win.onDesktop))}catch(err){shellLog('navigation shape: '+err.message)}
}
ipcMain.on('android-shell:navigation-bounds',(event,r)=>{
  const win=dockSender(event);
  if(!win||!Array.isArray(r)||!r.length||r.length>8||
    !r.every(b=>b&&['x','y','width','height'].every(k=>Number.isFinite(b[k]))&&b.width>0&&b.height>0))return;
  win.navigationBounds=r;shapeNavigation(win);
});
const shotOptions=require('./shot-options.cjs')(app.getPath('userData'),app.getPath('pictures'));
const snip=require('./snip.cjs')({layout,shellLog,shade,ensureSettingsHost,monitorSettings,
  readOptions:shotOptions.read,
  beforeGrab(display){
    const dock=panels.get(display.id);
    if(!dock||dock.isDestroyed()||!dock.isVisible()||dock.onDesktop||(!taskbar.read().auto&&dock!==splitOverlay))return false;
    // Only dismiss a transient overlay. Home and always-visible docks use
    // the user's normal screenshot bar visibility setting.
    dock.visibilityPolicy.dismiss();
    return !dock.isVisible();
  },
  insets(display){
    const dock=panels.get(display.id);
    if(!dock||dock.isDestroyed())return {};
    const bottom=dock.isVisible()?dock.getBounds().height:0;
    // The top status line belongs to Home. Do not crop an app's title bar.
    const top=dock.onDesktop&&desktop.isFocused()?Math.max(28,Math.min(48,display.bounds.height*.032)):0;
    return {top,bottom};
  }
});
ipcMain.handle('android-shell:screenshot',async event=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||!win.isVisible()||(win!==desktop&&panels.get(win.displayId)!==win))return;
  externalKeys.hide();
  return snip.begin(screen.getDisplayMatching(win.getBounds()));
});
function createPanel(opts,display){
  const win=new BrowserWindow({...opts,...layout(display),resizable:false,movable:false,fullscreenable:false,
    skipTaskbar:true,focusable:false,hasShadow:false,thickFrame:false,minimizable:false,maximizable:false,
    // Layered windows can stay clickable but stop painting after a Windows display change.
    transparent:true,backgroundColor:'#00000000'});
  win.displayId=display.id;
  shapeNavigation(win);
  win.visibilityPolicy=require('./dock-visibility.cjs')(win);
  win.once('closed',win.visibilityPolicy.dispose);
  panels.set(display.id,win);
  shade.add(opts,display,layout(display).height,win.visibilityPolicy);
  win.setAlwaysOnTop(true,'screen-saver');
  win.webContents.on('render-process-gone',()=>{dockHome.cancel(win);dockDrop.cancel(win)});
  win.on('closed',()=>{dockHome.cancel(win);dockDrop.cancel(win);panels.delete(display.id);shade.remove(display.id);});
  win.on('show',()=>{win.webContents.invalidate();if(shown)setImmediate(()=>{if(!win.isDestroyed()&&win.isVisible())presentBar()})});

  win.webContents.on('did-finish-load',()=>{
    dockDelivery.reset(win.webContents);
    publishTaskbar(win,taskbar.read());
    if(shown)updateDock();
  });
  return win;
}
let activeGuard,recoverGuard,lastFailure=0,restarts=0;
app.on('before-quit',()=>{closing=true;clearTimeout(recoverGuard);clearTimeout(runningTimer);});
async function sendPopupIcon(guard,id){
  const apps=await guardRequests.read('list',()=>native('list'));
  const row=apps.find(w=>w.id===id);
  if(!row||guard!==activeGuard)return;
  const key=windowKey(row);
  const data=preferences.owns(row)?require('electron').nativeImage.createFromPath(path.join(__dirname,'settings.png')).toDataURL():
    favorites.tile(key)?.icon||catalogIcons.get(row.appId?.toLowerCase())||catalogIcons.get(row.file?.toLowerCase());
  if(!data?.startsWith('data:image/'))return;
  const img=require('electron').nativeImage.createFromDataURL(data);
  if(img.isEmpty())return;
  const png=img.resize({width:96,height:96,quality:'best'}).toPNG().toString('base64');
  if(png.length<=90000)await guardRequests.read('bubble:'+id+':'+png,()=>false);
}
function keepPanel(){
  clearTimeout(recoverGuard);
  if(closing||!bar||bar.isDestroyed()||desktop.isDestroyed())return;
  const handles=[desktop,bar].map(w=>w.getNativeWindowHandle().readBigUInt64LE().toString());
  if(!windowed&&!activeGuard)require('./panel-update.cjs')(path.join(__dirname,'../native'),shellLog);
  const guard=spawn(path.join(__dirname,'../native/TabletPanel.exe'),[String(process.pid),...handles],
    {windowsHide:true,stdio:['pipe','pipe','ignore'],detached:true});
  activeGuard=guard;
  guardRequests.attach(guard,id=>{
    shade.foregroundChanged();
    clearTimeout(forgetOrigin);lastExternal=id;
    recent.visit(id);
    updateRunning(id);
    presentBar();
  },data=>{
    if(data[0]==='ready'||data[0]==='failed'){
      require('fs').writeFile(path.join(app.getPath('userData'),'touch-status.json'),JSON.stringify({status:data[0],pid:guard.pid,launchMs:Math.round(process.uptime()*1000)}),()=>{});
    }
    if(data[0]==='splitdock'){
      if(guard===activeGuard&&!closing&&data.length===2&&/^\d+$/.test(data[1]))splitPanel(data[1]);
      return;
    }
    if(data[0]==='dockmode'){
      if(guard===activeGuard&&!closing){
        dockHomeActive=data[1]==='1';
        // The helper may report the previous foreground after Electron's
        // focus event. The subsequent desktop transition supersedes it.
        if(dockHomeActive&&currentWindow)updateRunning();
        presentBar();
      }
      return;
    }
    if(data[0]==='bottomnav'){
      const [,x,y,id,action]=data;
      if(activeGuard!==guard||closing||data.length!==5||!/^\d+-\d+$/.test(id)||
         ![x,y].every(n=>/^-?\d+$/.test(n))||!['home','recent','older','newer'].includes(action))return;
      const display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:Number(x)+5,y:Number(y)+5}));
      const panel=panels.get(display.id);
      if(!panel||panel.isDestroyed()||panel.isVisible())return;
      frontOfDock(panel).then(front=>{
        if(activeGuard!==guard||closing||desktop.isDestroyed()||panel.isDestroyed()||panel.isVisible())return;
        if(!front)return panel.visibilityPolicy.reveal();
        if(front!==id)return;
        // First upward swipe in immersive split reveals navigation. Swiping
        // the revealed bar still goes Home, and hold still opens Recents.
        if(action==='home'&&panel===splitOverlay)return panel.visibilityPolicy.reveal();
        if(action==='home'||action==='recent')return navigateShell(null,action);
        if(panel.navCycle===false)return panel.visibilityPolicy.reveal();
        return cycleWindow(panel,action,id);
      }).catch(()=>{});
      return;
    }
    if(data[0]==='dock'){
      if(guard!==activeGuard||closing||!data.slice(1,3).every(s=>/^-?\d+$/.test(s))||data.length!==3)return;
      const point=screen.screenToDipPoint({x:Number(data[1]),y:Number(data[2])});
      panels.get(screen.getDisplayNearestPoint(point).id)?.visibilityPolicy.reveal();
      return;
    }
    if(data[0]==='failed'){readyPanel=false;presentBar()}
    if(data[0]==='sideback'){
      const [,id]=data;
      if(guard!==activeGuard||closing||data.length!==2||!/^\d+-\d+$/.test(id)||!multiWindow.backEnabled())return;
      if(snip.back()||shade.dismiss(true)||preferences.back(id)||fileManager.back(id))return;
      guardRequests.read('sideback:'+id,()=>false);
      return;
    }
    if(data[0]==='side'||data[0]==='sidepos'){
      if(activeGuard!==guard||!edgePrefs.get().enabled)return;
      if(data[0]==='sidepos'){
        const patch=edgePrefs.moved(data);
        if(!patch||edgePrefs.get().locked||!saveEdge(patch)){
          guardRequests.read(edgePrefs.command(),()=>false);
        }
      }else{
        const display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:Number(data[1])+5,y:Number(data[2])+5}));
        showEdge(display.id,false);
      }
      return;
    }
    if(data[0]==='ready'){
      guardRequests.read('taskbar:'+Number(!taskbar.read().auto),()=>false);
      guardRequests.read('poptheme:'+(chosenTheme||(require('electron').nativeTheme.shouldUseDarkColors?'dark':'light')),()=>false);
      guardRequests.read('typing:'+Number(keyLayout().auto),()=>false);
      guardRequests.read(multiWindow.command(),()=>false);
      guardRequests.read(multiWindow.sides(),()=>false);
      guardRequests.read(multiWindow.fullSplit(),()=>false);
      guardRequests.read(multiWindow.back(),()=>false);
      updateHeaderDelay(touchTiming.read());
      guardRequests.read(multiWindow.header(),()=>false);
      guardRequests.read(multiWindow.menu(),()=>false);
      guardRequests.read(edgePrefs.command(),()=>false);readyPanel=true;presentBar();loginReady();if(!windowed)snip.bind();}
    if(data[0]==='keyboard'){
      if(activeGuard===guard&&keyLayout().auto&&!closing&&bar&&!bar.isDestroyed()&&
        data[1]===currentWindow&&!preferences.owns({id:data[1]})&&!fileManager.owns({id:data[1]}))externalKeys.auto(bar,data[1],data[2],data[3]);
      return;
    }
    if(data[0]==='bubble'){
      if(activeGuard===guard&&/^\d+-\d+$/.test(data[1]))sendPopupIcon(guard,data[1]).catch(()=>{});
      return;
    }
    if(data[0]==='savepair'){
      if(activeGuard===guard)pairSaver.save(data.slice(1)).catch(()=>dockNotice('Не удалось сохранить группу'));
      return;
    }
    if(data[0]==='sidesplit'){
      const [,x,y,id,edge]=data;
      if(activeGuard!==guard||closing||!multiWindow.read().split||!/^\d+-\d+$/.test(id)||
         !['left','right','bottom'].includes(edge)||![x,y].every(n=>/^-?\d+$/.test(n)))return;
      const display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:Number(x)+5,y:Number(y)+5}));
      const panel=panels.get(display.id);
      if(!panel||panel.isDestroyed())return;
      // The first app follows the fingers. Offer the new app on the freed side.
      frontOfDock(panel).then(front=>{
        if(front===id&&activeGuard===guard&&!closing&&!desktop.isDestroyed()&&multiWindow.read().split)
          showDesktop(edge==='bottom'?{splitFrom:id}:{splitFrom:id,splitSide:edge==='left'?'right':'left'});
      }).catch(()=>{});
      return;
    }
    if(data[0]==='splitpick'){
      const [,id,side]=data;
      if(data.length>3||side!=null&&!isSide(side))return;
      if(activeGuard===guard&&!closing&&!desktop.isDestroyed()&&/^\d+-\d+$/.test(id)&&id===currentWindow)
        showDesktop(side?{splitFrom:id,splitSide:side}:{splitFrom:id});
      return;
    }
    if(data[0]==='deskpick'){
      if(guard===activeGuard&&!closing&&!switchingDesk&&data.length===2&&/^\d+-\d+$/.test(data[1])){
        const id=data[1];
        if(!captionMove.start(latestRows.find(w=>w.id===id)))dockNotice('Не удалось подтвердить активное окно');
      }
      return;
    }
    if(data[0]==='deskpull'){
      if(guard===activeGuard&&!switchingDesk)deskPull.start(data[1]);
      return;
    }
    if(data[0]==='popup'){
      const id=data[1];
      if(/^\d+-\d+$/.test(id)&&id===currentWindow)
        guardRequests.read((workspaces.desk(id)?'layout:deskpopup:':'layout:popup:')+id,()=>false).then(ok=>{if(!ok)dockNotice('Окно не поддерживает изменение размера');});
      return;
    }
    shade.edge(data);
  });
  const lost=()=>{
    if(activeGuard!==guard||closing)return;
    activeGuard=null;readyPanel=false;splitPanel('0');
    shade.edge(['failed']);
    if(!bar||bar.isDestroyed()||desktop.isDestroyed())return;
    // Keep the dock reachable during the native helper's restart. Use the
    // renderer's own top-edge gestures until native touch is available again.
    presentBar();
    const now=Date.now();
    restarts=now-lastFailure>60000?1:restarts+1;lastFailure=now;
    if(restarts>4){
      shellLog('System panel repeatedly failed, returning to Windows');
      app.quit();return;
    }
    shellLog('Restoring system panel '+restarts);
    recoverGuard=setTimeout(keepPanel,300*restarts);
  };
  guard.once('exit',lost);
  guard.once('error',lost);
  guard.unref();
}
ipcMain.on('android-shell:dock-contact',(event,down)=>{
  if(typeof down==='boolean')dockSender(event)?.visibilityPolicy.contact(down);
});
ipcMain.on('android-shell:dock-gesture',(event,action)=>{
  const panel=dockSender(event);
  if(!panel||event.senderFrame!==panel.webContents.mainFrame)return;
  if(action==='cycle-on'||action==='cycle-off'){
    panel.navCycle=action==='cycle-on';
    return;
  }
  if(!panel.isVisible())return;
  if(action==='touchpad'&&!closing)padSession.toggle(panel);
  if(action==='hide')panel.visibilityPolicy.dismiss();
  if(action==='settings')preferences.reveal('taskbar').catch(()=>false).then(ok=>{if(!ok)dockNotice('Не удалось открыть настройки')});
});
function presentBar(options,entering=null){
  if(!desktop||desktop.isDestroyed())return;
  const prefs=options||taskbar.read();
  for(const win of panels.values()){
    if(win.isDestroyed())continue;
    // Until the host receives the readiness signal, it verifies the home dock.
    // A background launch must not hide the very buttons being checked.
    const checkingLogin=!!login&&!reported;
    const onDesktop=win===bar&&(checkingLogin||(readyPanel?(dockHomeActive??desktop.isFocused()):desktop.isFocused()));
    const overlay=win===splitOverlay&&!onDesktop;
    // The explicit "Always show" setting must also apply when an app owns
    // the foreground. The native shape still limits it to navigation controls.
    const pinned=!prefs.auto&&win!==splitOverlay;
    const leftHome=win.onDesktop===true&&!onDesktop;
    win.visibilityPolicy.sync(pinned||onDesktop||checkingLogin,leftHome||(overlay&&entering===win));
    shade.showHandle(win.displayId,!onDesktop);
    if(onDesktop&&activeDockId)updateDock('','');
    if(win.onDesktop!==onDesktop){
      win.onDesktop=onDesktop;
      shapeNavigation(win);
      win.webContents.send('dex',{onDesktop});
    }
  }
}
function resetDesktopGestures() {
  swipeWindows.clear();
  externalKeys.hide();
  previous.reset();
  dockDrop.cancel();dockHome.cancel();folderHome.cancel();pairs.cancel();
  restorePair.cancel();
}
function showDesktop(action) {
  resetDesktopGestures();
  if(action==='home'){lastExternal='';workspaces.activate(0);}
  if (desktop.isMinimized()) desktop.restore();
  desktop.show();
  desktop.focus();
  desktop.webContents.send('dex',action);
  presentBar();
}
function protectSurface(win){
  win.setMenu(null);
  const contents=win.webContents;
  contents.setWindowOpenHandler(()=>({action:'deny'}));
  contents.on('will-navigate',e=>e.preventDefault());
  const hash=win===desktop?(windowed?'preview':'desktop'):'bar';
  const selector=win===desktop?'.screen .status':'.bar .navigation button';
  const {surfaceRecovery,reloadSurface}=require('./surface-recovery.cjs');
  const {dispose}=surfaceRecovery(win,{
    load:()=>reloadSurface(win,path.join(__dirname,'../dist/index.html'),hash),
    verify:()=>contents.executeJavaScript('!!window.androidShell && !!document.querySelector('+JSON.stringify(selector)+')'),
    log:reason=>shellLog(hash+' '+reason),
    fail:()=>{if(!closing){shellLog('surface recovery exhausted');app.quit();}}
  });
  app.once('before-quit',dispose);
  win.once('closed',()=>{
    app.removeListener('before-quit',dispose);
    if(!closing&&(win===desktop||win===bar)){shellLog('window closed');app.quit();}
  });
}
function create() {
  discover.watch(refresh);
  const opts = {
    frame:false, show:false, backgroundColor:'#111624', autoHideMenuBar:true,
    webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,
      preload:path.join(__dirname,'preload.cjs')}
  };
  desktop = new BrowserWindow({...opts,width:1280,height:800,fullscreen:!windowed});
  if (!windowed) {
    bar=createPanel(opts,screen.getPrimaryDisplay());
    for(const display of screen.getAllDisplays())if(!panels.has(display.id))createPanel(opts,display);
    let pendingRestore;
    const restorePanels=()=>{
      clearTimeout(pendingRestore);
      pendingRestore=setTimeout(()=>{
        if(!shown||desktop.isDestroyed())return;
        updateBar();presentBar();floatWindow.resize();
        for(const win of panels.values())if(!win.isDestroyed())win.webContents.invalidate();
      },150);
    };
    screen.on('display-metrics-changed',(_,display,fields)=>{
      if(fields.some(k=>['bounds','scaleFactor','rotation'].includes(k)))updatePadAvailability();
      if(fields.some(x=>['bounds','scaleFactor','rotation','workArea'].includes(x)))restorePanels();
    });
    const power=require('electron').powerMonitor;
    for(const [event,key,value] of [['lock-screen','locked',true],['unlock-screen','locked',false],['suspend','asleep',true],['resume','asleep',false]]){
      power.on(event,()=>{
        reminderState[key]=value;resetReminder();
        if(value){padSession.stop();noticeEvents.stop();}
        else if(!reminderState.asleep&&!reminderState.locked)refreshCounts(true);
      });
    }
    power.on('resume',restorePanels);
    power.on('unlock-screen',restorePanels);
    app.on('child-process-gone',(_,info)=>{if(info.type==='GPU')restorePanels();});
    screen.on('display-added',(_,display)=>{
      updatePadAvailability();
      if(panels.has(display.id))return;
      const win=createPanel(opts,display);
      protectSurface(win);
      win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'bar'}).then(()=>{
        if(!closing&&!win.isDestroyed())presentBar();
      }).catch(()=>{
        if(!closing&&!win.isDestroyed()){shellLog('new panel load failed');win.close();}
      });
    });
    screen.on('display-removed',(_,display)=>{
      updatePadAvailability();
      const old=panels.get(display.id);
      if(old===bar){
        bar=panels.get(screen.getPrimaryDisplay().id);
        if(bar)keepPanel();
      }
      old?.close();
    });
    desktop.on('minimize',presentBar);
    desktop.on('focus',()=>{dockHomeActive=true;presentBar()});
    desktop.on('focus',()=>{
      clearTimeout(forgetOrigin);
      forgetOrigin=setTimeout(()=>{lastExternal='';},380);
      refreshCounts();updateRunning();
    });
    desktop.on('blur',()=>{dockHomeActive=false;setImmediate(presentBar)});
  }
  for(const win of [desktop,...panels.values()])protectSurface(win);
  const file = path.join(__dirname,'../dist/index.html');
  Promise.all([
    desktop.loadFile(file,{hash:windowed?'preview':'desktop'}),
    ...[...panels.values()].map(win=>win.loadFile(file,{hash:'bar'}))
  ]).then(()=>{
    if(smoke){
      setTimeout(async()=>{
        let result;
        try{
          result=await desktop.webContents.executeJavaScript(`({
            bridge:!!window.androidShell,
            screen:!!document.querySelector('.screen'),
            buttons:document.querySelectorAll('.navigation button').length
          })`);
        }catch(error){result={error:String(error)}}
        try{fs.writeFileSync(path.join(smokeProfile,'result.json'),JSON.stringify(result))}finally{app.quit()}
      },1200);
      return;
    }
    desktop.show();
    updateBar();
    presentBar();
    shown=true;
    keepPanel();
    loginReady();
    updateDock();
  }).catch(()=>app.quit());
}
let catalog,catalogEntries=[],catalogRevision=0,registeredPrograms=null;
const removedApps=require('./removed-apps.cjs')();
function reconcileRemoved(){
  const removed=removedApps.collect(catalogEntries,registeredPrograms);
  if(!removed.size)return;
  if(!favorites.removeApps(removed))dockNotice('Не удалось обновить избранное');
  updateDock();
  if(desktop&&!desktop.isDestroyed())desktop.webContents.send('dex',{catalog,removedApps:[...removed]});
}
let pack={};
try{pack=require('./icon-pack.json');}catch{}
let refreshing,refreshAgain=false,signature='',catalogIcons=new Map();
const cachedIcons=path.join(app.getPath('userData'),'extra-icons.json');
let extra={};
try{extra=JSON.parse(require('fs').readFileSync(cachedIcons,'utf8'));Object.assign(pack,extra);}catch{}
function publish(all){
  const entries=replaceApps(all);
  catalogEntries=entries;
  browserSplit.catalog(entries);
  catalog=entries.map(a=>{
    const actions=edgeTasks.actionsFor(a);
    return {id:a.id,name:a.name,icon:pack[a.id],...(a.aliases?.length?{aliases:a.aliases}:{}),...(browserSplit.supports(a)&&browserSplit.canonical(a.id)===a.id?{multiInstance:true}:{}),removable:a.canRemove===true,...(a.desktopFile?{desktopFile:true}:{}),...(actions.length?{actions}:{})};
  });
  favorites.catalog(entries,catalog);catalogRevision++;
  updateRunning(currentWindow);
  sourceApps=new Map(entries.map(a=>[a.name.toLowerCase(),a.id]));
  noticeSenders=new Map();
  for(const a of entries){
    const key=a.aumid||a.appUserModelId;
    if(!key)continue;
    const source=require('./notice-rules.cjs').sourceKey(key.toLowerCase());
    noticeSenders.set(source,{source,name:a.name,appKey:a.id,icon:pack[a.id]});
  }
  for(const a of entries)if(a.appUserModelId)sourceApps.set(a.appUserModelId.toLowerCase(),a.id);
  for(const a of entries)if(a.aumid)sourceApps.set(a.aumid.toLowerCase(),a.id);
  sourceApps.set('windows.defender.securitycenter',sourceApps.get('безопасность windows'));
  refreshCounts(true);
  loginReady();
  catalogIcons=new Map();
  for(const a of all){
    if(!pack[a.id])continue;
    if(a.aumid)catalogIcons.set(a.aumid.toLowerCase(),pack[a.id]);
    if(a.target&&!a.arguments)catalogIcons.set(a.target.toLowerCase(),pack[a.id]);
  }
  updateDock();
  return catalog;
}
function refresh(){
  // A second installer can finish while the first set of icons is loading.
  // Coalesce those events, but keep one pass after the last change.
  if(refreshing){refreshAgain=true;return refreshing;}
  refreshing=(async()=>{
    do{
      refreshAgain=false;
      await scanCatalog();
    }while(refreshAgain&&!closing);
    if(!closing)reconcileRemoved();
    return catalog;
  })().catch(err=>{shellLog('Catalog refresh failed '+(err.code||err.name));return catalog;}).finally(()=>{refreshing=null;});
  return refreshing;
}
async function scanCatalog(){
    const links=await discover.shortcuts();
    if(closing)return;
    const [packages,additional,registrations]=await Promise.all([
      discover.storeApps(),discover.additional(links),require('./uninstall-windows.cjs').inventory('',links).catch(()=>null)
    ]);
    const {resolve}=require('./uninstall-target.cjs');
    const {registrationId}=require('./app-inventory.cjs');
    registeredPrograms=registrations?new Set(registrations.map(registrationId).filter(Boolean)):null;
    const shortcuts=[];
    for(const app of [...links,...additional]){
      const plan=registrations&&resolve(app,registrations);
      const canRemove=app.desktopFile===true||(registrations?!!plan?.file&&await fs.promises.access(plan.file).then(()=>true,()=>false):!!findApp(app.id)?.canRemove);
      shortcuts.push({...app,canRemove,registrationId:registrations?registrationId(plan):findApp(app.id)?.registrationId});
    }
    const all=discover.merge([...shortcuts,...packages]);
    const key=JSON.stringify(all);
    if(key===signature)return catalog;
    for(const game of all.filter(a=>a.steam&&a.source)){
      const art=await require('./steam-art.cjs')(game.source);
      if(art)pack[game.id]=art;
    }
    const missing=all.filter(a=>!pack[a.id]);
    const images=await discover.extract(missing.map(a=>a.aumid?'shell:AppsFolder\\'+a.aumid:a.iconFile||a.source||a.target));
    for(let offset=0;offset<missing.length;offset+=6){
      if(closing)return;
      await Promise.all(missing.slice(offset,offset+6).map(async(a,index)=>{
        const i=offset+index;
        const img=images[i]?'data:image/png;base64,'+images[i]:await icon(a.target);
        if(img)pack[a.id]=extra[a.id]=img;
      }));
    }
    if(closing)return;
    if(missing.length)require('fs').writeFile(cachedIcons,JSON.stringify(extra),()=>{});
    signature=key;
    publish(all);
    preferences.appsChanged();
    if(desktop&&!desktop.isDestroyed())desktop.webContents.send('dex',{catalog});
    for(const win of BrowserWindow.getAllWindows()){
      if(!win.isDestroyed()&&shade.selected(win)?.browse&&!win.webContents.isDestroyed())
        win.webContents.send('dex',{catalog});
    }
    return catalog;
}
const windowsWalls=require('./windows-wallpapers.cjs')();
ipcMain.handle('android-shell:windows-walls',async(event,action,id)=>{
  if(!desktop||desktop.isDestroyed()||desktop.webContents!==event.sender)return null;
  return windowsWalls(action,id).catch(()=>null);
});
let openingCatalog;
ipcMain.handle('android-shell:get-apps',()=>{
  if(catalog)return catalog;
  if(!openingCatalog)openingCatalog=discover.shortcuts().then(links=>{
    if(!catalog&&!closing){
      publish(discover.merge([...links,...discover.cached()]));
      setTimeout(()=>{if(!closing)refresh()},350);
    }
    return catalog||[];
  }).finally(()=>{openingCatalog=null});
  return openingCatalog;
});
const confirmUninstall=require('./uninstall.cjs')({
  find:async id=>{
    const app=findApp(id);
    if(app?.source||app?.desktopFile&&!app.origin){
      const row=(await discover.shortcuts()).find(row=>row.id===id);
      return row&&{...row,name:app.name};
    }
    return app;
  },show:(owner,options)=>require('electron').dialog.showMessageBox(owner,options),
  recycle:file=>require('electron').shell.trashItem(file),
  feedback:message=>{if(!closing)dockNotice(message)},
  capture:(plan,app)=>removedApps.capture(plan,app,catalogEntries),
  refresh:async(plan,id,record)=>{
    if(closing)return;
    if(record?.family)discover.forgetPackage(plan.family);
    removedApps.track(record);
    const revision=catalogRevision;
    await refresh();
    if(revision===catalogRevision)preferences.appsChanged();
    const key=require('./app-inventory.cjs').registrationId(plan);
    if(!key||!registeredPrograms)return;
    return {registered:registeredPrograms.has(key),shortcut:!!findApp(id)};
  }
});
ipcMain.handle('android-shell:uninstall',async(event,id)=>{
  if(!desktop||desktop.isDestroyed()||event.sender!==desktop.webContents||event.senderFrame!==event.sender.mainFrame||!desktop.isVisible()||typeof id!=='string')return false;
  const app=findApp(id);
  return app?.canRemove===true&&confirmUninstall(desktop,app);
});
let nextTunProbe=0,tunProbePending=false;
ipcMain.handle('android-shell:get-os-state',event=>{
  // Battery updates stay frequent. Tunnel discovery starts a native process,
  // so reconcile it at most twice per minute while the desktop is active.
  if(desktop&&!desktop.isDestroyed()&&event.sender===desktop.webContents&&
    event.senderFrame===desktop.webContents.mainFrame&&!tunProbePending&&Date.now()>=nextTunProbe){
    nextTunProbe=Date.now()+30000;tunProbePending=true;
    vpn(desktop,'tun-status').catch(()=>{}).finally(()=>{tunProbePending=false;});
  }
  return guardRequests.read('state',getOsState);
});
function control(exe,key,value=0) {
  return new Promise(resolve => execFile(path.join(__dirname,'../native',exe),
    [key,String(value)],{windowsHide:true,timeout:6500},(error,out)=>{
      if(error) return resolve(null);
      try {resolve(JSON.parse(out||'{}'));} catch {resolve(null);}
    }));
}
const quickState=require('./quick-control.cjs')(win=>win===desktop||shade.ownsOpen(win));
ipcMain.handle('android-shell:quick-state',(event,op,value)=>{
  if(event.senderFrame!==event.sender.mainFrame)return null;
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||!win.isVisible()||(win!==desktop&&!shade.ownsOpen(win)))return null;
  if(win!==desktop&&!['quick','notifications','expanded'].includes(win.kind)&&op!=='read')return null;
  return quickState(op,value,win);
});
const connections=require('./connections.cjs')((args,payload)=>new Promise(done=>{
  const child=execFile(path.join(__dirname,'../native/Connections.exe'),args,{windowsHide:true,timeout:args[0]==='join'?17000:11500,encoding:'utf8'},(err,out)=>{
    try{done(err?null:JSON.parse(out));}catch{done(null);}
  });
  if(payload&&child.stdin){
    child.stdin.on('error',()=>done(null));
    child.stdin.end(JSON.stringify(payload),'utf8');
  }
}));
ipcMain.handle('android-shell:connections',(event,action,token)=>{
  const w=BrowserWindow.fromWebContents(event.sender);
  if(!w||!w.isVisible()||(w!==desktop&&!shade.ownsOpen(w)))return null;
  if(action==='unpair'&&(event.senderFrame!==w.webContents.mainFrame||(w===desktop&&!w.isFocused())))return null;
  return connections(w,action,token);
});
const media=require('./media.cjs')();
app.on('before-quit',media.stop);
ipcMain.handle('android-shell:media',(event,action,token,value)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||event.senderFrame!==event.sender.mainFrame||!win.isVisible()||(action!=='read'&&!win.isFocused())||
    (win!==desktop&&(!shade.ownsOpen(win)||!['quick','expanded','notifications'].includes(win.kind))))return null;
  return media.request(win,action,token,value);
});
ipcMain.handle('android-shell:controls',(_,key,value)=>systemControls(key,value));
async function systemControls(key,value){
  if(key==='read') {
    const [system,radio]=await Promise.all([control('Controls.exe','read'),control('Radio.exe','read')]);
    return {...system,...radio};
  }
  if (!Number.isInteger(value)||value<0||value>100) return null;
  if(['wifi','bluetooth'].includes(key)) return control('Radio.exe',key,value?1:0);
  if(['volume','mute','brightness'].includes(key)) return control('Controls.exe',key,value);
  return null;
}
async function windowList(windows){
  return Promise.all(windows.map(async w=>{
    const file=(w.file||'').toLowerCase();
    const system=appSystem(w),settingsWindow=system==='settings';
    const asset=catalogIcons.get(w.appId?.toLowerCase()) || catalogIcons.get(file);
    const iconData=asset||w.icon||(!file.endsWith('\\applicationframehost.exe')?await icon(w.file):null);
    const exe=path.win32.basename(file,'.exe');
    const group=system==='files'?'files':settingsWindow?'settings':w.appId?.toLowerCase()||
      (exe==='applicationframehost'||!file?w.id:file);
    const name=system==='files'?'Мои файлы':settingsWindow?'Настройки':
      exe==='explorer'?'Проводник':exe==='applicationframehost'?w.title:path.win32.basename(w.file||'').replace(/\.exe$/i,'')||w.title;
    return {id:w.id,windowToken:windowToken(w),desk:workspaces.desk(w.id),title:w.title,system,group,name,icon:iconData,minimized:!!w.minimized,appKey:favorites.key(system,w)};
  }));
}
// A passive Recents update only sends the full inventory when it changed.
// Other callers continue to request a plain list. Keep the revision local.
let recentRevision=0,recentStamp='',recentCatalog;
ipcMain.handle('android-shell:windows',async (event,revision)=>{
  if(event.sender!==desktop.webContents)return [];
  if(revision==='shortcut'){
    // No previews, icon extraction or split-layout scan for a long press.
    const rows=await deskRows();
    if(!rows||closing)return null;
    focusIds=new Set(rows.map(w=>w.id));
    return rows.map(w=>({id:w.id,appKey:windowKey(w),windowToken:windowToken(w)}));
  }
  const watching=Number.isSafeInteger(revision);
  if(watching&&revision>0&&!desktop.isFocused())return null;
  const [result,layouts]=await Promise.all([deskRows(),guardRequests.read('splits',()=>[])]);
  if(!result)throw Error('No window inventory');
  const windows=recent.order(result);
  focusIds=new Set(windows.map(w=>w.id));
  let version;
  if(watching){
    const stamp=JSON.stringify([windows.map(w=>[w.id,w.instance,w.appId,w.client,w.title,w.minimized,workspaces.desk(w.id)]),layouts]);
    if(recentStamp!==stamp||recentCatalog!==catalog){
      recentStamp=stamp;recentCatalog=catalog;recentRevision++;
    }
    version=recentRevision;
    if(version===revision)return null;
  }
  const rows=await windowList(windows);
  const families=new Map(),splits=splitIndex(rows,layouts);
  const items=rows.map(({group,...w})=>{
    if(!families.has(group))families.set(group,w.id);
    if(splits.has(w.id))w.split=splits.get(w.id);
    return {...w,family:families.get(group)};
  });
  return watching?{version,items}:items;
});
async function arrangeDeskWindow(id,foregroundOnly=false){
  const slot=workspaces.slot(id),desk=workspaces.desk(id);
  if(slot<0||!desk)return;
  const ok=await guardRequests.read('layout:'+(foregroundOnly?'deskfront':'desk')+':'+id+':'+slot,()=>false);
  if(ok&&desk===workspaces.desk(id))workspaces.placed(id);
}
let switchingDesk=false;
const captionMove=require('./caption-move.cjs')({
  spaces:workspaces,list:deskRows,show:showDesktop,
  front:id=>!closing&&id===currentWindow&&!desktop.isDestroyed(),
  picker:()=>!closing&&!desktop.isDestroyed()&&desktop.isFocused(),
  open:focusLive,undesk:id=>guardRequests.read('layout:undesk:'+id,()=>false)
});
const deskPull=require('./desk-pull.cjs')({
  spaces:workspaces,
  current:id=>!closing&&desktop&&!desktop.isDestroyed()&&id===currentWindow&&multiWindow.read().header,
  send:data=>desktop.webContents.send('dex',data),list:deskRows,open:openWorkspace,
  layout:(mode,id)=>guardRequests.read('layout:'+mode+':'+id,()=>false)
});
async function switchDesk(n){
  if(switchingDesk||!Number.isInteger(n)||n<0||n>4)return false;
  switchingDesk=true;
  try{
    const live=n?await deskRows():[];
    if(!live)return false;
    const rows=recent.order(live);
    const ids=rows.filter(w=>workspaces.desk(w.id)===n&&workspaces.visible(w)).map(w=>w.id);
    if(closing||desktop.isDestroyed())return false;
    // Hand focus back to the launcher before raising another group. Otherwise
    // the flyout's blur/hide can interrupt the native foreground transition.
    if(desktop.isMinimized())desktop.restore();
    desktop.show();desktop.focus();
    const handle=desktop.getNativeWindowHandle().readBigUInt64LE().toString();
    const inFront=()=>guardRequests.read('homefront:'+handle,()=>desktop.isFocused());
    let active=await inFront();
    for(let i=0;i<8&&!active;i++){await sleep(30);active=await inFront();}
    if(!active)return false;
    shade.dismiss(false);
    if(!ids.length){
      showDesktop('home');
      workspaces.activate(n);
      resumeDesk(n);
      return true;
    }
    if(!await openWorkspace(ids)){
      dockNotice('Не удалось открыть рабочий стол');
      return false;
    }
    desktop.webContents.send('dex','home');
    resumeDesk(n);
    return true;
  }finally{switchingDesk=false;}
}
const deskLaunch=require('./desk-launch.cjs')({
  another:browserSplit,
  known:id=>!!findApp(id),list:deskRows,key:windowKey,loaded:w=>packageLaunch.loaded(w),
  spaces:workspaces,open:openWorkspace,front:()=>currentWindow,sleep:ms=>sleep(ms),
  allowed:()=>!closing&&!switchingDesk&&desktop&&!desktop.isDestroyed(),
  launch:id=>id==='settings'||/^windows\.immersivecontrolpanel_/i.test(findApp(id)?.aumid||'')?
    openPreferences():id==='files'?fileManager.open():launchApp(id,packagedApps)
});
ipcMain.handle('android-shell:workspace',async(event,action,n,id)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  const home=win===desktop;
  if(!win||event.senderFrame!==event.sender.mainFrame||(!home&&(!win.isVisible()||!['quick','expanded','notifications'].includes(win.kind)||!shade.ownsOpen(win))))return false;
  if(action==='relocate'&&home&&event.senderFrame===event.sender.mainFrame){
    if(switchingDesk)return false;
    switchingDesk=true;
    try{return await captionMove.finish(id,n)}
    catch{return false}
    finally{switchingDesk=false}
  }
  if(action==='header'&&home){
    if(switchingDesk)return false;
    switchingDesk=true;
    try{return await deskPull.finish(id,n)}
    catch{dockNotice('Не удалось перейти в DeX');return false}
    finally{switchingDesk=false}
  }
  if(action==='status')return workspaces.active;
  if(action==='restore-status')return deskSession.auto;
  if(action==='restore-set'){
    if(n===true&&!await deskRows())return false;
    return deskSession.configure(n);
  }
  if(action==='enter'&&home)return switchDesk(n);
  if(action==='switch')return switchDesk(n);
  if(!home)return false;
  if(action==='cancel-launch'){deskLaunch.cancel(n);return true;}
  if((action==='launch'||action==='launch-new')&&event.senderFrame===desktop.webContents.mainFrame&&desktop.isVisible()){
    return deskLaunch.run(n,id,action==='launch-new');
  }
  if(action==='assign-split'){
    if(switchingDesk||!desktop.isFocused())return false;
    const [rows,layouts]=await Promise.all([deskRows(),guardRequests.read('splits',()=>null)]);
    if(closing||switchingDesk||desktop.isDestroyed()||!desktop.isFocused()||rows!==latestRows||
      !workspaces.transferSplit(n,id,rows,layouts,focusIds))return false;
    if(!n)await Promise.all(id.ids.map(win=>guardRequests.read('layout:undesk:'+win,()=>false)));
    return true;
  }
  const detach=action==='drop'?latestRows.filter(w=>workspaces.desk(w.id)===n).map(w=>w.id):
    action==='assign'&&n===0&&workspaces.desk(id)?[id]:[];
  if(!workspaces.edit(action,n,id,focusIds))return false;
  if(action==='drop')restorePair.drop(n);
  await Promise.all(detach.map(win=>guardRequests.read('layout:undesk:'+win,()=>false)));
  return true;
});
async function openWorkspace(ids,resumed=null,valid=()=>true){
  if(!desktop||desktop.isDestroyed()||!ids.length)return false;
  const n=workspaces.desk(ids[0]);
  if(!n||ids.some(id=>workspaces.desk(id)!==n))return false;
  if(desktop.isMinimized())desktop.restore();
  const handle=desktop.getNativeWindowHandle().readBigUInt64LE().toString();
  const requested=new Set(ids);
  const layouts=await guardRequests.read('splits',()=>windowed?[]:null);
  const current=()=>!closing&&!desktop.isDestroyed()&&valid(true)&&ids.every(id=>workspaces.desk(id)===n);
  if(!Array.isArray(layouts)||!current())return false;
  const ordered=recent.order(latestRows).filter(row=>requested.has(row.id));
  const target=ordered.find(w=>w.id===ids[0]);
  if(!target||ordered.length!==requested.size)return false;
  // Only the chosen task may recall its minimized panes. Restore under
  // the native divider lock before Windows can break a trio into a pair.
  const task=splitIndex(ordered,layouts).get(target.id);
  if(resumed&&(!task||task.ids.length!==resumed.length||!resumed.every(id=>task.ids.includes(id))))return false;
  const chosen=new Set(task?.ids||[target.id]);
  if(!resumed&&task&&ordered.some(w=>chosen.has(w.id)&&w.minimized)){
    if(!await guardRequests.read('layout:resume:'+task.ids.join(':'),()=>false)||!current())return false;
  }
  const neighbors=ordered.filter(w=>w!==target&&(chosen.has(w.id)||workspaces.visible(w)));
  const {show,park}=planDesk([target,...neighbors],windowKey,layouts);
  const ok=await native('workspace',[handle,...show]);
  if(ok){
    recent.visit(ids[0]);workspaces.activate(n);workspaces.opened(show);
    if(park.length&&park.every(id=>workspaces.desk(id)===n))await native('park',[ids[0],...park]);
    await Promise.all(show.map(id=>arrangeDeskWindow(id)));
  }
  return ok;
}
const pairSaver=createSaver({
  canRepeat:browserSplit.known,remember:(id,slots)=>restorePair.remember(id,slots),
  edge:edgePrefs,
  list:()=>guardRequests.read('list',()=>native('list')),key:windowKey,favorites,notice:dockNotice,
  publish:updateDock,send:data=>desktop.webContents.send('dex',data)
});
ipcMain.handle('android-shell:pair-saved',(event,...args)=>{
  if(event.sender===desktop.webContents)pairSaver.confirm(...args);
});
const {pairLayout,trioLayout,isSide}=require('./pair-layout.cjs');
async function placePair(first,second,launched=false,meta=null){
  if(first===second||![first,second].every(id=>/^\d+-\d+$/.test(id)))return false;
  const layout=pairLayout(first,second,meta);
  if(!layout||!await guardRequests.read(layout,()=>false))return false;
  workspaces.link([first,second],meta?.keys);
  // The large pane must cover its peer when restoring an edge-focused pair.
  const secondFirst=meta?.portion===100||(meta?.portion!==900&&launched&&currentWindow===second);
  const ids=secondFirst?[second,first]:[first,second];
  const raised=await native('group',ids);
  if(raised)recent.visit(ids[0]);
  return raised;
}
async function placeTrio(ids,meta){
  const layout=trioLayout(ids,meta);
  if(!layout||!await guardRequests.read(layout,()=>false))return false;
  workspaces.link(ids,meta.keys);
  const first=ids.includes(currentWindow)?currentWindow:ids[0];
  const raised=await native('group',[first,...ids.filter(id=>id!==first)]);
  if(raised)recent.visit(first);
  return raised;
}
async function placePopup(id){
  if(closing||!/^\d+-\d+$/.test(id))return false;
  const mode=workspaces.desk(id)?'deskpopup':'popup';
  return await guardRequests.read('layout:'+mode+':'+id,()=>false)&&focusLive(id);
}
const restorePair=createRestorer({
  memory:require('./pair-session.cjs')({
    file:path.join(app.getPath('userData'),'pair-session.json'),
    report:error=>shellLog('pair session '+error+' failed')
  }),
  activeDesk:()=>workspaces.active,deskOf:workspaces.desk,
  canRepeat:browserSplit.known,another:browserSplit.open,canonical:browserSplit.canonical,
  list:async()=>{
    const rows=await deskRows();
    return rows?workspaces.order(recent.order(rows)):null;
  },
  key:windowKey,known:id=>!closing&&!!findApp(id),launch:launchEntry,place:placePair,placeTrio,popup:placePopup,
  focus:()=>currentWindow,sleep:ms=>sleep(ms)
});
async function openPair(id){
  pairs.cancel();
  const ok=await restorePair.open(id);
  if(!ok&&!closing&&!desktop.isDestroyed()&&!desktop.isFocused())dockNotice('Не удалось открыть группу окон');
  return ok;
}
let savingNav=false,savingMulti=false;
ipcMain.handle('android-shell:multi-window',async(event,key,value)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||closing||desktop.isDestroyed())return false;
  if(key==='pick'){
    const panel=dockSender(event);
    if(!panel||!multiWindow.read().split)return false;
    // On a non-activating touch dock, Electron can report the desktop as focused
    // while a Windows app is in front. Front() excludes the shell and dialogs.
    const id=await frontOfDock(panel);
    if(!id||closing||desktop.isDestroyed())return false;
    showDesktop({splitFrom:id});
    return true;
  }
  if(win!==desktop&&!shade.ownsOpen(win))return false;
  if(key==='read')return multiWindow.read();
  if(key==='sideBack'||key==='sensitivity'||key==='gestures'){
    if(win!==desktop||!readyPanel||savingNav)return false;
    const before=multiWindow.read();
    if(!multiWindow.set(key,value))return false;
    savingNav=true;
    try{
      if(!await guardRequests.read(multiWindow.back(),()=>false)){
        multiWindow.set(key,before[key]);
        guardRequests.read(multiWindow.back(),()=>false);
        return false;
      }
      const navigation=multiWindow.read();
      for(const target of [desktop,...panels.values()]){
        if(!target.isDestroyed())target.webContents.send('dex',{navigation});
      }
      return navigation;
    }finally{savingNav=false}
  }
  if(!readyPanel||savingMulti)return false;
  const command=key==='fullSplit'?multiWindow.fullSplit:key==='split'?multiWindow.sides:key==='header'?multiWindow.header:key==='headerMenu'?multiWindow.menu:
    key==='corner'||key==='cornerSize'?multiWindow.command:null;
  if(!command)return false;
  const before=multiWindow.read();
  if(!multiWindow.set(key,value))return false;
  savingMulti=true;
  try{
    if(await guardRequests.read(command(),()=>false).catch(()=>false))return multiWindow.read();
    multiWindow.set(key,before[key]);
    await guardRequests.read(command(),()=>false).catch(()=>false);
    return false;
  }finally{savingMulti=false}
});
async function splitPartner(id){
  return id?guardRequests.read('partner:'+id,()=>null):null;
}
function frontOfDock(win){
  if(win.isDestroyed())return null;
  return guardRequests.read('front:'+win.getNativeWindowHandle().readBigUInt64LE(),()=>null);
}
const edgeTasks=require('./edge-tasks.cjs')({
  capture:async display=>{await snip.begin(display);return true},
  search:()=>{showDesktop('search');return true},
  cast:()=>openSection('ms-settings-connectabledevices:devicediscovery'),
  settings:key=>preferences.reveal(key)
});
ipcMain.handle('android-shell:app-action',async(event,id,key)=>{
  if(closing||event.senderFrame!==event.sender.mainFrame||typeof id!=='string'||typeof key!=='string')return false;
  const owner=BrowserWindow.fromWebContents(event.sender);
  if(!owner||!owner.isVisible()||!edgeTasks.actionsFor(findApp(id)).includes(key))return false;
  const home=owner===desktop;
  const edge=!home&&shade.ownsOpen(owner)&&owner.kind==='edge';
  const popup=!home&&!edge&&shade.selected(owner);
  if(!home&&!edge){
    if(!popup||owner.confirmingRemoval||!favorites.has(popup.appKey))return false;
    if(popup.browse){
      const row=favorites.list().find(a=>a.appKey===popup.appKey);
      if(!row?.members?.includes(id))return false;
    }else if((popup.baseKey||popup.appKey)!==id)return false;
  }
  const display=home?screen.getDisplayMatching(owner.getBounds()):screen.getAllDisplays().find(d=>d.id===owner.displayId);
  if(!display)return false;
  if(edge)shade.closeEdge(owner);
  else if(popup)shade.hideFavorite(owner);
  externalKeys.hide();
  // Let the menu leave the desktop before the screen is captured.
  await sleep(key==='capture'?180:55);
  if(closing||owner.isDestroyed()||!home&&owner.opened||!edgeTasks.actionsFor(findApp(id)).includes(key))return false;
  const ok=await edgeTasks.open(key,display).catch(()=>false);
  if(!ok&&!home){panels.get(display.id)?.visibilityPolicy.reveal();dockNotice('Не удалось выполнить действие')}
  return !!ok;
});
function saveEdge(patch){
  const before=edgePrefs.command(),saved=edgePrefs.update(patch);
  if(saved&&before!==edgePrefs.command())guardRequests.read(edgePrefs.command(),()=>false);
  return saved;
}
async function showEdge(displayId,settings){
  const win=panels.get(displayId);
  if(!win||win.isDestroyed())return false;
  const first=await frontOfDock(win);
  if(closing||win.isDestroyed())return false;
  const home=desktop.isFocused()||win.isFocused()&&!first;
  return shade.showEdge(displayId,{first,settings},()=>{
    if(closing||desktop.isDestroyed()||win.isDestroyed())return;
    // Restore only when one of our tool windows still has focus after dismissal.
    const owner=BrowserWindow.getFocusedWindow();
    if(!owner||owner!==win&&owner.isVisible())return;
    if(home)desktop.focus();
    else if(first)native('focus',first);
  });
}
ipcMain.handle('android-shell:edge',async(event,action,id,x,y)=>{
  if(event.sender===desktop.webContents&&action==='settings')return bar&&showEdge(bar.displayId,true);
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||!shade.ownsOpen(win)||win.kind!=='edge')return false;
  const {first,settings}=win.item;
  if(action==='read'){
    const windows=recent.order(await guardRequests.read('list',()=>native('list')));
    const partner=await splitPartner(first);
    if(win.isDestroyed()||!shade.ownsOpen(win)||win.item?.first!==first)return false;
    win.item.partner=partner;
    return {splitAxis:partner?.axis,availableTasks:edgeTasks.available,prefs:edgePrefs.get(),recent:[...new Set(windows.map(windowKey).filter(k=>k&&favorites.tile(k)))].slice(0,25),
      canSplit:!!first,settings,revision:catalogRevision,apps:id===catalogRevision?null:(catalog||[]),badges:lastCounts||[]};
  }
  if(action==='keys'){
    win.setFocusable(true);win.focus();return true;
  }
  if(action==='save')return saveEdge(id);
  if(action==='task'){
    const current=edgePrefs.get();
    if(!current.panels.includes('tasks')||!current.tasks.includes(id)||!edgeTasks.available.includes(id))return false;
    const display=screen.getAllDisplays().find(d=>d.id===win.displayId);
    if(!display)return false;
    shade.closeEdge(win);
    externalKeys.hide();
    // Hide the translucent flyout before grabbing pixels or handing Windows the foreground.
    await sleep(id==='capture'?175:65);
    if(closing||desktop.isDestroyed()||win.isDestroyed()||win.opened)return false;
    const ok=await edgeTasks.open(id,display).catch(()=>false);
    if(!ok){panels.get(display.id)?.visibilityPolicy.reveal();dockNotice('Не удалось выполнить действие')}
    return ok;
  }
  if(action==='arrange'){
    if(closing||event.senderFrame!==event.sender.mainFrame||typeof id!=='string'||!findApp(id)||
       decodePair(id)||!(x==='details'||x==='popup'||isSide(x)))return false;
    if(x==='details'){
      shade.closeEdge(win);
      if(!await preferences.reveal({appId:id}).catch(()=>false))dockNotice('Не удалось открыть сведения о приложении');
      return true;
    }
    if(!first){
      // From Home, let the user choose a second app before starting either one.
      shade.closeEdge(win);
      restorePair.cancel();pairs.cancel();
      if(x==='popup'){
        if(!await restorePair.suggest([id],null))dockNotice('Не удалось открыть всплывающее окно');
      }else showDesktop({splitApp:id,splitSide:x});
      return true;
    }
  }else if(action!=='launch'&&action!=='drop'||typeof id!=='string')return false;
  const pair=decodePair(id);
  if(pair?!edgePrefs.get().items.includes(id):!findApp(id))return false;
  const panel=panels.get(win.displayId);
  if(!panel||panel.isDestroyed())return false;
  let zone=action==='arrange'?x:null;
  if(action==='drop'){
    if(!first||pair)return false;
    const {width,height}=win.getContentBounds();
    zone=require('./dock-drop.cjs').zoneAt(x,y,width,height);
    if(zone==='cancel')return false;
  }
  const partner=win.item.partner;
  shade.closeEdge(win);
  restorePair.cancel();pairs.cancel();
  if(pair)return openPair(id);
  if(!zone){
    if(!await activateApp(id))dockNotice('Не удалось открыть приложение');
    return true;
  }
  // Let Windows return focus from the panel before checking the original owner.
  await sleep(70);
  if(!await pairs.open(first,id,{zone,win:panel,partner}))dockNotice('Не удалось разместить окно. Выберите другое приложение');
  return true;
});
const dockHome=require('./dock-home.cjs')({
  home:()=>desktop,bar:()=>bar,favorites,shade,refresh:updateDock,notice:dockNotice
});
const folderHome=require('./folder-home.cjs')({
  home:()=>desktop,bar:()=>bar,favorites,shade,refresh:updateDock,notice:dockNotice
});
ipcMain.on('android-shell:folder-home',(event,...args)=>{
  if(event.senderFrame===event.sender.mainFrame)folderHome.input(BrowserWindow.fromWebContents(event.sender),...args);
});
const actionDrag=require('./action-drag.cjs')({home:()=>desktop,bar:()=>bar,shade,favorites});
ipcMain.on('android-shell:action-drag',(event,...args)=>{
  if(event.senderFrame===event.sender.mainFrame)actionDrag.input(BrowserWindow.fromWebContents(event.sender),...args);
});
ipcMain.on('android-shell:dock-home',(event,...args)=>dockHome.input(dockSender(event),...args));
ipcMain.on('android-shell:home-placed',(event,token,ok)=>{
  if(event.senderFrame!==event.sender.mainFrame)return;
  if(typeof token==='string')folderHome.placed(event.sender,token,ok===true);
  else dockHome.placed(event.sender,token,ok===true);
});
const {zoneAt:folderZone}=require('./dock-drop.cjs');
const dockDrop=require('./dock-drop.cjs').controller({
  bounds:win=>{
    const display=screen.getAllDisplays().find(d=>d.id===win.displayId);
    return display&&{width:display.bounds.width,height:display.bounds.height-layout(display).height};
  },
  lookup:key=>typeof key==='string'&&!decodePair(key)&&!decodeAction(key)&&favorites.has(key)&&favorites.tile(key),
  preview:shade.preview,notice:dockNotice,front:frontOfDock,partner:splitPartner,
  release:shade.releaseFavorite,dismiss:shade.dismissMenu,
  open:(first,key,meta)=>{
    restorePair.cancel();
    const view=pinWindows.view(latestRows).get(key);
    return pairs.open(first,favorites.base(key),view?.multiple?{...meta,window:view.selected}:meta);
  }
});
ipcMain.on('android-shell:dock-drag',(event,...args)=>dockDrop.input(dockSender(event),...args));
const placeDrop=(a,b,options)=>require('./dock-drop.cjs').place(a,b,options,{guardRequests,native,recent,link:workspaces.link});
const pairs=require('./pair.cjs')({
  another:browserSplit.open,canonical:browserSplit.canonical,
  list:()=>guardRequests.read('list',()=>native('list')),
  key:windowKey,launch:launchEntry,sleep:ms=>sleep(ms),
  place:(a,b,started,meta)=>meta?.zone?placeDrop(a,b,meta):placePair(a,b,started,meta),
  active:async(first,second,started,meta)=>{
    if(closing||!desktop||desktop.isDestroyed())return false;
    if(!meta?.zone)return desktop.isFocused()||started&&[first,second].includes(currentWindow);
    const front=await frontOfDock(meta.win);
    return !!front&&(front===first||started&&front===second);
  }
});
ipcMain.handle('android-shell:window-mode',async(event,mode,ids,side,selected)=>{
  if(side!=null&&!isSide(side))return false;
  if(event.sender!==desktop.webContents)return false;
  let placement=side?{side}:null;
  if(['split','split-app','split-new'].includes(mode)&&selected!=null){
    if(!Array.isArray(ids)||typeof selected!=='string'||!desktop.isFocused()||closing)return false;
    const rows=await deskRows();
    const origin=rows?.find(r=>r.id===ids[0]);
    if(!origin||windowToken(origin)!==selected||closing||desktop.isDestroyed()||!desktop.isFocused())return false;
    placement={...placement,originInstance:origin.instance};
  }
  if(mode==='cancel-pair'){pairs.cancel();restorePair.cancel();return true;}
  if(mode==='split-start-new'){
    if(closing||!desktop.isFocused()||event.senderFrame!==desktop.webContents.mainFrame||!isSide(side)||
       !Array.isArray(ids)||ids.length!==2||!ids.every(id=>typeof id==='string'&&findApp(id))||
       !browserSplit.known(ids[1])||browserSplit.canonical(ids[1])!==ids[1])return false;
    restorePair.cancel();
    const ok=await pairs.open(null,ids[1],placement,true,ids[0]);
    if(!ok&&!closing&&!desktop.isDestroyed()&&!desktop.isFocused())dockNotice('Не удалось открыть новое окно в режиме разделения');
    return ok;
  }
  if(mode==='popup-app'||mode==='split-apps'){
    if(closing||!desktop.isFocused()||(mode==='popup-app')!==(side==null))return false;
    pairs.cancel();
    const ok=await restorePair.suggest(ids,side);
    if(!ok&&!closing&&!desktop.isDestroyed()&&!desktop.isFocused())dockNotice('Не удалось разместить приложение');
    return ok;
  }
  restorePair.cancel();
  if(mode==='split-app'||mode==='split-new'){
    if(!Array.isArray(ids)||ids.length!==2||!focusIds.has(ids[0])||typeof ids[1]!=='string'||!findApp(ids[1]))return false;
    const fresh=mode==='split-new';
    if(fresh&&(event.senderFrame!==desktop.webContents.mainFrame||!browserSplit.known(ids[1])||browserSplit.canonical(ids[1])!==ids[1]))return false;
    const ok=await pairs.open(ids[0],ids[1],placement,fresh);
    if(!ok&&!desktop.isDestroyed()&&!desktop.isFocused())dockNotice('Не удалось разделить экран. Выберите окно в «Недавних»');
    return ok;
  }
  pairs.cancel();
  if(mode==='resume-split')return restoreWindowGroup(ids,focusIds,selected);
  if(mode==='group'){
    if(event.sender!==desktop.webContents||!Array.isArray(ids)||!ids.length||ids.length>256||
      !ids.every(id=>typeof id==='string'&&focusIds.has(id)&&/^\d+-\d+$/.test(id)))return false;
    if(!await deskRows())return false;
    const opened=await openWorkspace(ids);
    if(opened)resumeDesk(workspaces.desk(ids[0]));
    return opened;
  }
  if(event.sender!==desktop.webContents||!['popup','split','full'].includes(mode)||!Array.isArray(ids)||
     ids.length!==(mode==='split'?2:1)||!ids.every(id=>focusIds.has(id)&&/^\d+-\d+$/.test(id)))return false;
  if(mode==='split')return placePair(ids[0],ids[1],false,placement);
  if(mode==='popup')return placePopup(ids[0]);
  const positioned=await guardRequests.read('layout:'+mode+':'+ids[0],()=>false);
  return positioned&&focusLive(ids[0]);
});
ipcMain.handle('android-shell:close-windows',async(event,ids,scope,tokens)=>{
  if(event.sender!==desktop.webContents||!Array.isArray(ids)||!ids.length||
    !ids.every(id=>typeof id==='string'&&/^\d+-\d+$/.test(id)&&focusIds.has(id)))return [];
  // Match the window the user actually saw, even if Windows reused its handle.
  if(!Array.isArray(tokens)||tokens.length!==ids.length)return [];
  const rows=await deskRows();
  if(!rows||closing)return [];
  const instances=new Map(rows.map(w=>[w.id,windowToken(w)]));
  ids=ids.filter((id,i)=>instances.has(id)&&instances.get(id)===tokens[i]);
  if(!ids.length)return [];
  if(scope!==undefined){
    if(!Number.isInteger(scope)||scope<0||scope>4)return [];
    ids=ids.filter(id=>workspaces.desk(id)===scope);
    if(!ids.length)return [];
  }
  const sent=await native('close-list',[...new Set(ids)]);
  setTimeout(()=>updateRunning(currentWindow),300);
  return sent;
});
ipcMain.handle('android-shell:dock',e=>{
  dockDelivery.reset(e.sender);
  const panel=dockSender(e);
  if(panel)publishTaskbar(panel,taskbar.read());
  updateDock();
  if(e.sender===desktop.webContents)e.sender.send('dex',{navigation:multiWindow.read()});
  if(e.sender===desktop.webContents&&bar?.favoriteBounds)e.sender.send('dex',{dockBounds:bar.favoriteBounds});
  if(lastCounts)e.sender.send('dex',{badges:lastCounts});
});
ipcMain.handle('android-shell:previews', async event => {
  if(event.sender!==desktop.webContents || !focusIds.size) return {};
  const ids=new Set([...focusIds].map(id=>id.split('-')[0]));
  const sources=await desktopCapturer.getSources({types:['window'],fetchWindowIcons:true,thumbnailSize:{width:480,height:288}});
  const shots={};
  for(const src of sources){
    const id=src.id.split(':')[1];
    if(ids.has(id))shots[id]={
      image:src.thumbnail.isEmpty()?null:src.thumbnail.toDataURL(),
      icon:src.appIcon&&!src.appIcon.isEmpty()?src.appIcon.toDataURL():null
    };
  }
  return shots;
});
function restoreWindowGroup(ids,allowed,selected,valid){
  return resumeSplit(ids,{
    selected,valid,focusIds:allowed,desk:workspaces.desk,read:key=>guardRequests.read(key,()=>false),
    raise:async order=>{
      const n=workspaces.desk(order[0]);
      if(n){
        const rows=await deskRows();
        if(!rows||order.some(id=>workspaces.desk(id)!==n||!allowed.has(id)))return false;
        const local=rows.filter(w=>allowed.has(w.id));
        return openWorkspace(workspaces.members(order[0],local),order,valid);
      }
      const raised=await native('group',order);
      if(raised){
        recent.visit(order[0]);workspaces.activate(workspaces.desk(order[0]));workspaces.opened(order);
      }
      return raised;
    }
  });
}
async function focusLive(id){
  if(workspaces.desk(id)){
    const live=await deskRows();
    if(!live||!live.some(w=>w.id===id))return false;
    const rows=recent.order(live);
    if(await openWorkspace(workspaces.members(id,rows)))return true;
  }
  const ok=await native('focus',id);
  if(ok){recent.visit(id);workspaces.activate(workspaces.desk(id));}
  return ok;
}
const activateExternal=createActivator({
  list:async()=>{
    const live=await deskRows();
    if(!live)throw Error('No window inventory');
    return workspaces.order(recent.order(live.filter(packageLaunch.loaded)));
  },
  key:windowKey,focus:async id=>{
    const desk=workspaces.active;
    if(!desk||workspaces.desk(id))return focusLive(id);
    const live=await deskRows();
    if(!live)return false;
    const rows=recent.order(live);
    if(workspaces.active!==desk||!workspaces.edit('assign',desk,id,new Set(rows.map(w=>w.id))))return false;
    if(await openWorkspace(workspaces.members(id,rows)))return true;
    workspaces.edit('assign',0,id,new Set([id]));
    return false;
  },launch:launchEntry
});
async function activateShortcut(id,displayId){
  const ref=decodeAction(id);
  const display=screen.getAllDisplays().find(d=>d.id===displayId);
  if(!display||!ref)return false;
  externalKeys.hide();
  await sleep(ref.key==='capture'?180:55);
  if(closing||!edgeTasks.actionsFor(findApp(ref.owner)).includes(ref.key))return false;
  const ok=await edgeTasks.open(ref.key,display).catch(()=>false);
  if(!ok){panels.get(display.id)?.visibilityPolicy.reveal();dockNotice('Не удалось выполнить действие')}
  return !!ok;
}
function activateApp(id){
  return id==='settings'||/^windows\.immersivecontrolpanel_/i.test(findApp(id)?.aumid||'')?openPreferences():activateExternal(browserSplit.canonical(id));
}
ipcMain.handle('android-shell:focus',async(event,id,minimizeId)=>{

  if(typeof id==='string'&&id.startsWith('saved:')){
    const key=id.slice(6);
    if(!favorites.has(key)||event.sender!==desktop.webContents&&!dockSender(event))return false;
    if(decodePair(key))return (event.sender===desktop.webContents||!!dockSender(event))&&openPair(key);
    restorePair.cancel();pairs.cancel();
    const panel=dockSender(event);
    const app=favorites.base(key);
    if(key.startsWith('action:'))return activateShortcut(key,(panel||bar)?.displayId);
    // A pin pressed on Home or Recents always opens the app, even if
    // the renderer still has the foreground id from an earlier frame.
    if(panel?.onDesktop)minimizeId=undefined;
    const previous=panel&&minimizedPins.get(key);
    if(previous&&(!minimizeId||minimizeId===previous.id)){
      const rows=await deskRows();
      const match=rows?.find(w=>w.id===previous.id&&w.instance===previous.instance&&windowKey(w)===app);
      minimizedPins.delete(key);
      if(match?.minimized&&workspaces.desk(match.id)===previous.desk){
        return focusLive(match.id);
      }
    }
    if(minimizeId){
      const row=latestRows.find(w=>w.id===minimizeId&&!w.minimized);
      if(!panel||!row||currentWindow!==row.id||windowKey(row)!==app||activeApp!==app)return false;
      const view=pinWindows.view(latestRows).get(key);
      if(view?.multiple&&!pinWindows.same(view.selected,row))return false;
      const handle=panel.getNativeWindowHandle().readBigUInt64LE();
      const minimized=await guardRequests.read('layout:minimize:'+row.id+':'+handle,()=>false);
      if(minimized){
        minimizedPins.set(key,{id:row.id,instance:row.instance,desk:workspaces.desk(row.id)});
        // Do not leave a second tap bound to a stale foreground window during the native transition.
        if(activeDockId===row.id)updateDock('','');
      }
      return minimized;
    }
    if(favorites.list().some(p=>p.baseKey===app)){
      const rows=await deskRows();
      if(!rows||!favorites.has(key))return false;
      const view=pinWindows.view(rows).get(key);
      if(view?.selected)return focusLive(view.selected.id);
      if(view?.multiple){
        if(!view.list.length)return pinWindows.launch(app,key,view,()=>activateApp(app));
        // Only integrations that can explicitly request a new, empty window
        // may do so. Never rerun arbitrary shortcut commands to get a copy.
        if(browserSplit.known(app)&&browserSplit.canonical(app)===app){
          return pinWindows.launch(app,key,view,async()=>{
            const cancel=workspaces.expect(app);
            let started=false;
            try{started=await browserSplit.open(app);return started}
            finally{if(!started)cancel?.()}
          });
        }
      }
    }
    return activateApp(app);
  }
  return focusIds.has(id)&&focusLive(id);
});
const swipeWindows=require('./swipe-windows.cjs')({
  // A nonactivating touch on the dock may make Electron report desktop
  // focus even when the native foreground is still the originating app.
  front:async panel=>{
    const id=await frontOfDock(panel);
    if(id)return id;
    if(panel!==bar||closing||desktop.isDestroyed())return null;
    const h=desktop.getNativeWindowHandle().readBigUInt64LE();
    return await guardRequests.read('homefront:'+h,()=>false)?'':null;
  },
  list:deskRows,order:recent.order,desk:workspaces.desk,workspace:()=>workspaces.active,
  layouts:()=>guardRequests.read('splits',()=>null),focus:focusLive,group:restoreWindowGroup
});
const previous=require('./previous.cjs')({
  list:deskRows,order:recent.order,desk:workspaces.desk,workspace:()=>workspaces.active,
  layouts:()=>guardRequests.read('splits',()=>null),focus:focusLive,group:restoreWindowGroup,
  foreground:(panel,resuming)=>!closing&&!panel.isDestroyed()&&!desktop.isDestroyed()&&
    (resuming||panel.isVisible()&&desktop.isFocused()),
  clear:()=>{if(!closing&&!desktop.isDestroyed())desktop.webContents.send('dex','home')}
});
ipcMain.handle('android-shell:action',(event,action)=>navigateShell(event,action));
async function cycleWindow(panel,action,origin){
  previous.reset();
  const ok=await swipeWindows.move(panel,action,origin).catch(()=>false);
  if(ok&&!desktop.isDestroyed())desktop.webContents.send('dex','home');
  return ok;
}
async function navigateShell(event,action){
  if(action==='notifications'&&reminderPanel&&!reminderPanel.isDestroyed()&&event?.sender===reminderPanel.webContents)clearReminder();
  const fromKeyboard=!event;
  if(action==='older'||action==='newer'){
    const panel=event&&dockSender(event);
    if(!panel||!panel.isVisible()||closing||event.senderFrame!==panel.webContents.mainFrame)return false;
    return cycleWindow(panel,action);
  }
  swipeWindows.clear();
  if(castWatcher&&['home','back','apps','recent','quick','notifications','search','shortcuts'].includes(action)){
    const dismissed=await control('CastView.exe','dismiss');
    if(action==='back'&&dismissed)return;
  }
  if(externalKeys.hide()&&action==='back')return;
  if(action==='previous'){
    const panel=dockSender(event);
    if(!panel||!panel.isVisible())return false;
    return previous.returnTo(panel);
  }
  if (!['home','apps','search','quick','notifications','recent','back','shortcuts'].includes(action)) return;
  previous.reset();
  if(action==='back'){if(snip.back())return;}
  else snip.dismiss();
  if(shade.dismiss(action==='back')&&action==='back')return;
  if(action==='shortcuts')return preferences.reveal('shortcuts');
  if((action==='quick'||action==='notifications')&&!desktop.isFocused()){
    const win=fromKeyboard?null:BrowserWindow.fromWebContents(event.sender);
    const display=fromKeyboard?screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id:win?.displayId;
    // A repeat reminder and a long Home press open the same panels as the
    // top edge. Remember the actual caller for dragging a notification out.
    const panel=fromKeyboard?null:dockSender(event);
    const origin=panel?await frontOfDock(panel):lastExternal;
    if(closing||desktop.isDestroyed()||panel?.isDestroyed())return false;
    return shade.open(display??screen.getPrimaryDisplay().id,action,origin);
  }
  if(action==='back' && !desktop.isFocused()){
    if(await guardRequests.read('gpd:back',()=>false))return true;
    const panel=fromKeyboard?bar:dockSender(event);
    const front=panel&&await frontOfDock(panel);
    if(front&&(preferences.back(front)||fileManager.back(front)))return true;
    return native('back');
  }
  if(action!=='recent')return showDesktop(action);
  const panel=fromKeyboard?null:dockSender(event);
  const fallback=lastExternal||(desktop.isFocused()?'':currentWindow);
  const check=panel?frontOfDock(panel):null;
  return previous.open(panel,fallback,workspaces.active,check,()=>showDesktop('recent'));
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const request=login&&path.join(hostDir,login+'.ready.settings');
let settingsJob=null,settingsMonitor,settingsEpoch=0,preparingHost=null;
const packageLaunch=require('./package-launch.cjs');
const packagedApps=packageLaunch.create({
  ensure:ensureSettingsHost,release:monitorSettings,report:shellLog,
  read:()=>guardRequests.read('list',()=>native('list'))
});
function dockNotice(text){
  for(const win of panels.values())if(!win.isDestroyed())win.webContents.send('dex',{notice:text});
}
const {launchSettings,findSettings}=require('./settings-window.cjs');
// Win+K's native picker uses a transient shell host, just like packaged Settings.
// Launch its registered protocol directly so no keystrokes reach other apps.
let castWatcher;
function observeCast(){
  return new Promise(resolve=>{
    const watcher=castWatcher=spawn(path.join(__dirname,'../native/CastView.exe'),[],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    const timer=setTimeout(()=>watcher.kill(),8500);
    watcher.stdout.once('data',chunk=>{
      if(!chunk.toString().startsWith('opened'))return;
      clearTimeout(timer);
      resolve(true);
    });
    const ended=()=>{
      clearTimeout(timer);
      if(castWatcher===watcher)castWatcher=null;
      resolve(false);
    };
    watcher.once('error',ended);watcher.once('exit',ended);
  });
}
app.once('before-quit',()=>castWatcher?.kill());
async function resumeSettingsHost(){
  // The host owns Explorer for the lifetime of the open Settings frame.
  // Absence of an inventory is never evidence that it is safe to release.
  for(let i=0;i<80&&!closing;i++){
    if(fs.existsSync(request+'.ready')){
      const rows=await deskRows();
      if(!closing&&rows&&findSettings(rows)){
        packagedApps.inherit(rows);
        shellLog('Settings session resumed');
        monitorSettings();
        if(process.argv.includes('--restore-preferences'))await preferences.open();
        return;
      }
    }
    await sleep(160);
  }
  if(!closing)shellLog('Settings session not confirmed, keeping Windows host');
}
function monitorSettings(){
  if(!request)return;
  const epoch=++settingsEpoch;
  let misses=0;
  const poll=async()=>{
    if(epoch!==settingsEpoch)return;
    let busy=true;
    try{
      const rows=await guardRequests.read('list',()=>native('list'));
      if(Array.isArray(rows)&&!rows.failed)busy=!!findSettings(rows)||packagedApps.needsHost(rows);
    }catch{}
    if(epoch!==settingsEpoch)return;
    if(busy||castWatcher||settingsJob||preparingHost)misses=0;
    else if(++misses>=4){
      // The shell consumes .done but keeps the last .ready file until it exits.
      // Never treat that old acknowledgement as proof of a running host.
      try{
        fs.rmSync(request+'.ready',{force:true});
        fs.writeFileSync(request+'.done','closed');
      }catch{settingsMonitor=setTimeout(poll,1200);}
      return;
    }
    settingsMonitor=setTimeout(poll,1200);
  };
  settingsMonitor=setTimeout(poll,1200);
}
async function ensureSettingsHost(){
  if(!request)return;
  settingsEpoch++;clearTimeout(settingsMonitor);
  if(preparingHost)return preparingHost;
  if(fs.existsSync(request+'.ready')&&!fs.existsSync(request+'.done'))return;
  preparingHost=prepareHost().finally(()=>{preparingHost=null;});
  return preparingHost;
}
async function prepareHost(){
  for(const ending of ['.done','.ready'])fs.rmSync(request+ending,{force:true});
  fs.writeFileSync(request,'settings');
  for(let i=0;i<160;i++){
    await sleep(100);
    if(fs.existsSync(request+'.ready'))return;
  }
  throw Error('Settings host timeout');
}
async function openSection(uri){
  // A second touch during the initial shell activation should still navigate.
  if(settingsJob){
    if(settingsJob.uri===uri)return settingsJob;
    await settingsJob;
    return openSection(uri);
  }
  settingsJob=(async()=>{
    const page=uri.split('?')[0];
    const casting=uri==='ms-settings-connectabledevices:devicediscovery';
    dockNotice(casting?'Поиск беспроводных дисплеев…':'Открываю параметры…');
    try{
      await ensureSettingsHost();
      if(casting){
        if(castWatcher){castWatcher.kill();castWatcher=null;}
        await shell.openExternal(uri);
        if(!await observeCast())throw Error('Cast flyout not detected');
        shellLog('Cast picker opened');
        dockNotice('');
        return true;
      }
      const win=await launchSettings(uri,{
        open:link=>shell.openExternal(link),activate:packagedApps.open,sleep,
        read:()=>guardRequests.read('list',()=>native('list'))
      });
      // Let the Settings child grant focus to the verified system window.
      if(preferences.owns({id:currentWindow})){
        preferences.systemTarget(win.id);
        await sleep(140);
      }
      if(!await native('focus',win.id)){
        preferences.systemTarget(win.id);
        await sleep(210);
        if(!await native('focus',win.id))throw Error('Settings did not receive focus');
      }
      shellLog('Settings opened '+page);
      dockNotice('');
      return true;
    }catch(err){
      shellLog('Settings failed '+page+' '+err.message);
      dockNotice(casting?'Не удалось открыть выбор беспроводного дисплея':'Параметры не открылись. Повторите попытку.');
      return false;
    }finally{monitorSettings();}
  })().finally(()=>{settingsJob=null;});
  settingsJob.uri=uri;
  return settingsJob;
}
// Background badge refreshes read metadata only unless the user enabled history.
let noticeSenders=new Map();
let sourceApps=new Map(),lastCounts,readingCounts=false,countsAgain=false,lastRead=0;
function identify(item){
  const key=item.appId?.toLowerCase()||'';
  const appKey=key.startsWith('windows.immersivecontrolpanel_')?'settings':
    key.startsWith('microsoft.windowscalculator_')?'calc':
    sourceApps.get(key)||sourceApps.get(item.name?.toLowerCase());
  return {appKey,...(key==='windows.defender.securitycenter'?{critical:true}:{}),icon:catalogIcons.get(key)||pack[appKey],name:item.name||'Windows'};
}
const noticeRules=require('./notice-rules.cjs').rules(path.join(app.getPath('userData'),'notification-rules.json'),()=>refreshCounts(true));
const repeat=require('./notice-repeat.cjs')({rules:noticeRules,identify});
const reminderState={locked:false,asleep:false};
const floatWindow=require('./float-window.cjs')({layout,action:(id,kind)=>floating.action(id,kind)});
const floatAvailable=async()=>{
  const focus=await control('FocusState.exe','read');
  return !!focus&&focus!=='active'&&!reminderState.locked&&!reminderState.asleep&&!closing;
};
const floating=require('./notice-floats.cjs')({
  lookup:source=>noticeSenders.get(source),rules:noticeRules,available:floatAvailable,
  display:cards=>floatWindow.show(cards),
  open:async key=>{
    if(closing||!findApp(key))return false;
    pairs.cancel();
    const ok=await restorePair.suggest([key],null).catch(()=>false);
    if(!ok&&!closing){bar?.visibilityPolicy?.reveal();dockNotice('Не удалось открыть всплывающее окно')}
    return ok;
  }
});
let reminderRevision=0,reminderTimer,reminderPanel;
function clearReminder(){
  clearTimeout(reminderTimer);
  const win=reminderPanel;
  reminderPanel=null;
  if(!win||win.isDestroyed())return;
  win.visibilityPolicy.retain('reminder',false);
  if(!win.webContents.isDestroyed())win.webContents.send('dex',{reminder:null});
}
function resetReminder(){reminderRevision++;clearReminder();repeat.clear();floating.clear()}
ipcMain.handle('android-shell:notice-repeat',(event,value)=>{
  if(!desktop||desktop.isDestroyed()||event.sender!==desktop.webContents||event.senderFrame!==event.sender.mainFrame)return false;
  reminderRevision++;clearReminder();repeat.set(value);floating.set(value);
  if(repeat.enabled()||floating.enabled())refreshCounts(true);
  return true;
});
async function showReminder(alert,revision){
  if(!alert||revision!==reminderRevision)return;
  const focus=await control('FocusState.exe','read');
  if(revision!==reminderRevision||focus==='active'||!focus||reminderState.locked||reminderState.asleep||
     !bar||bar.isDestroyed()||bar.webContents.isLoadingMainFrame()||countsAgain)return;
  clearReminder();
  const name=alert.items.length===1?alert.items[0].name:'Уведомления';
  const count=alert.items.reduce((n,item)=>n+item.count,0);
  reminderPanel=bar;
  bar.webContents.send('dex',{reminder:{name,count}});
  bar.visibilityPolicy.retain('reminder',true);
  reminderTimer=setTimeout(clearReminder,4500);
  if(alert.sound)shell.beep();
}
const noticeHistory=require('./notification-history.cjs')({
  file:path.join(app.getPath('userData'),'notifications.sealed'),
  secure:require('electron').safeStorage,rules:noticeRules,control
});
let noticesClosed=false;
const noticeEvents=require('./notice-events.cjs')(
  ()=>spawn(path.join(__dirname,'../native/NoticeWatch.exe'),[],{windowsHide:true,stdio:['pipe','pipe','ignore']}),
  ()=>{
    for(const w of BrowserWindow.getAllWindows()){
      if(!w.isDestroyed()&&w.isVisible()&&(w===desktop||shade.ownsOpen(w)))
        w.webContents.send('notifications-changed');
    }
    refreshCounts(true);
  }
);
app.whenReady().then(()=>noticeHistory.start());
app.once('will-quit',()=>{
  noticesClosed=true;noticeEvents.stop();resetReminder();noticeHistory.stop();noticeRules.stop();
});
async function refreshCounts(force=false){
  if(noticesClosed||reminderState.locked||reminderState.asleep)return;
  if(readingCounts){countsAgain=countsAgain||force;return;}
  if(!catalog||(!force&&Date.now()-lastRead<3500))return;
  lastRead=Date.now();readingCounts=true;
  try{
    const revision=reminderRevision;
    const result=await control('Notifications.exe','counts',noticeRules.detailed()||noticeHistory.enabled()||repeat.enabled()||floating.enabled()?'detailed':0);
    if(!result||result.status==='error'){floating.clear();return;}
    if(noticesClosed||reminderState.locked||reminderState.asleep)return;
    if(result.status==='ok'){
      noticeEvents.start();
      noticeHistory.sync(result.items);
    }else noticeEvents.stop();
    if(floating.enabled()&&revision===reminderRevision){
      if(result.status==='ok'){
        const items=result.items||[];
        const ok=!floating.needsFocus(items)||await floatAvailable();
        if(revision===reminderRevision&&!noticesClosed)floating.scan(items,!ok);
      }else floating.clear();
    }
    if(repeat.enabled()&&revision===reminderRevision&&!reminderState.locked&&!reminderState.asleep){
      if(result.status==='ok')await showReminder(repeat.scan(result.items||[]),revision);
      else resetReminder();
    }
    const rows=noticeRules.counts(result.items||[]).map(item=>({...identify(item),source:item.appId?require('./notice-rules.cjs').sourceKey(item.appId.toLowerCase()):undefined,count:item.count}));
    if(!force&&JSON.stringify(rows)===JSON.stringify(lastCounts))return;
    lastCounts=rows;
    for(const win of targets())win.webContents.send('dex',{badges:rows});
    for(const win of BrowserWindow.getAllWindows()){
      if(win.isDestroyed()||!win.isVisible()||!shade.ownsOpen(win))continue;
      const folder=win.kind==='favorite'&&win.item?.browse;
      if(!folder&&win.kind!=='edge')continue;
      const allowed=folder?badgeKeys(win.item):null;
      const panelBadges=rows.filter(r=>r.appKey&&(!allowed||allowed.has(r.appKey)))
        .map(({appKey,count,source})=>({appKey,count,source}));
      win.webContents.send('dex',{panelBadges});
    }
  }finally{
    readingCounts=false;
    if(countsAgain){countsAgain=false;refreshCounts(true);}
  }
}
const badgeTimer=setInterval(()=>{
  if(closing||reminderState.locked||reminderState.asleep)return;
  if(!noticeEvents.ready()||repeat.enabled()||floating.enabled()||Date.now()-lastRead>=60000)refreshCounts();
  updateRunning(currentWindow);
},12000);
app.once('will-quit',()=>clearInterval(badgeTimer));
const noticeDrop=require('./notice-drop.cjs')({
  home:()=>desktop,panelFor:id=>id==null?bar:panels.get(id),known:key=>!!findApp(key),
  shade,partner:splitPartner,front:frontOfDock,list:deskRows,key:windowKey,activate:activateApp,
  place:(first,key,meta)=>{restorePair.cancel();return pairs.open(first,key,meta)},
  arrange:id=>guardRequests.read((workspaces.desk(id)?'layout:deskpopup:':'layout:popup:')+id,()=>false),
  pick:showDesktop,sleep,report:dockNotice
});
const notifications=require('./notification-center.cjs')({
  place:noticeDrop.input,history:noticeHistory,
  control,identify,rules:noticeRules,senders:()=>noticeSenders,launch:activateApp,changed:()=>refreshCounts(true),
  registered:key=>{
    const id=sourceApps.get(key);
    const entry=id&&findApp(id);
    return entry&&[entry.aumid,entry.appUserModelId].some(s=>s?.toLowerCase()===key)?id:null;
  },
  settings:section=>openSection('ms-settings:'+section)
});
ipcMain.handle('android-shell:notifications',async(event,command)=>{
  const w=BrowserWindow.fromWebContents(event.sender);
  if(!w||!w.isVisible()||(w!==desktop&&!shade.ownsOpen(w)))return null;
  if(command?.action==='history'&&(event.senderFrame!==w.webContents.mainFrame||
     (w!==desktop&&!['notifications','expanded','quick'].includes(w.kind))))return null;
  if(['preview','preview-dismiss','preview-open'].includes(command?.action)&&
     (w!==desktop||event.senderFrame!==w.webContents.mainFrame))return null;
  if(command?.action==='cancel-lift'){noticeDrop.cancel(w,command.token);return null;}
  if(command?.action==='drop'||command?.action==='lift'){
    if(event.senderFrame!==w.webContents.mainFrame)return null;
    const result=await notifications(w,command).catch(()=>null);
    if(result?.status!=='ok')noticeDrop.cancel(w,command.token);
    return result;
  }
  return notifications(w,command);
});
const resumeDesk=require('./desk-resume.cjs')({
  memory:deskSession,workspaces,read:deskRows,key:windowKey,launch:launchEntry,
  arrange:arrangeDeskWindow,sleep,closing:()=>closing,
  failed:id=>dockNotice('Не удалось открыть '+(findApp(id)?.name||'приложение'))
});
const vpn=require('./vpn.cjs')({signal:on=>{
  if(desktop&&!desktop.isDestroyed())desktop.webContents.send('tun-indicator',on);
},tun:require('./v2ray-tun.cjs')(),catalog:()=>catalog||[],lookup:findApp,open:id=>activateApp(id)});
ipcMain.handle('android-shell:vpn',(event,action,id)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||event.senderFrame!==win.webContents.mainFrame||!win.isVisible()||
    (win!==desktop&&(!shade.ownsOpen(win)||!['quick','expanded','notifications'].includes(win.kind))))return null;
  return vpn(win,action,id);
});
const installed=require('./app-inventory.cjs').service({
  catalog:()=>catalog||[],find:findApp,senders:()=>noticeSenders,rules:noticeRules,changed:()=>refreshCounts(true),
  launch:id=>activateApp(id),
  details:id=>{
    const app=findApp(id);
    if(!app?.aumid)return openSection('ms-settings:appsfeatures');
    return openSection('ms-settings:appsfeatures-app?PFN='+encodeURIComponent(app.aumid.split('!')[0]));
  }
});
const preferencePage=require('./preference-pages.cjs');
function preferencesDesktop(){
  if(closing||!desktop||desktop.isDestroyed()||!desktop.isVisible()||desktop.isMinimized()||desktop.webContents.isCrashed())return null;
  return desktop.getNativeWindowHandle().readBigUInt64LE().toString();
}
async function showPreferencePage(key){
  const handle=preferencesDesktop();
  if(!handle||!await guardRequests.read('homefront:'+handle,()=>desktop.isFocused()))return false;
  if(preferencesDesktop()!==handle)return false;
  // The native transfer has already selected Home. Don't refocus it over a
  // newer app and don't reset the current DeX workspace.
  resetDesktopGestures();
  desktop.webContents.send('dex',{preference:key});
  presentBar();return true;
}
const projection=require('./projection.cjs')(entry=>packagedApps.open(entry));
const toastOptions=require('./toast-options.cjs')(control,()=>noticeSenders,identify);
const systemPages=require('./system-pages.cjs')();
const preferences=require('./preferences.cjs')({
  profile:app.getPath('userData'),timing:touchTiming.read,report:msg=>shellLog('Preferences '+msg),
  changed:()=>{if(!closing)updateRunning(currentWindow)},
  place:id=>guardRequests.read('layout:deskpopup:'+id,()=>false),
  focus:focusLive,
  dispatch:async(owner,method,key,value)=>{
    if(method==='preferences-desktop'){
      const handle=preferencesDesktop();
      return handle&&handle+'-'+process.pid;
    }
    if(method==='projection')return projection(key);
    if(method==='key-layout')return keyLayout(key,value);
    if(method==='read-theme')return chosenTheme||storedTheme||'dark';
    if(method==='theme')return applyTheme(key);
    if(method==='quick-state'&&(key==='read'||key==='hotspot'))return quickState(key,value);
    if(method==='controls')return systemControls(key,value);
    if(method==='vpn')return vpn(owner,key,value);
    if(method==='connections')return connections(owner,key,value);
    if(method==='open-settings'&&key==='windowsNative')return openSection('ms-settings:');
    if(method==='open-settings'&&key==='recycle')return fileManager.directory(':recycle');
    if(method==='open-settings'&&key==='record')return recorder.open();
    if(method==='open-settings'&&key==='secondDisplay')return openSection('ms-settings-connectabledevices:devicediscovery');
    if(method==='open-settings'&&key==='pairDevice')return pairDevice();
    if(method==='open-settings'&&typeof key==='string'&&Object.hasOwn(settings,key))
      return openSection('ms-settings:'+settings[key]);
    if(method==='preferences'){
      if(key==='focusMode'){
        if(value?.op==='system')return control('FocusState.exe','read');
        if(value?.op==='apps'){
          const rows=new Map([...noticeSenders.values()].map(a=>[a.appKey||a.source,{...a,key:a.appKey||a.source}]));
          const registered=await toastOptions({op:'read'});
          for(const item of registered?.items||[]){
            const key=item.appKey||item.source;
            if(!rows.has(key))rows.set(key,{key,name:item.name+(item.suffix?' · '+item.suffix:''),icon:item.icon});
          }
          return [...rows.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
        }
        return focusMode.run(value);
      }
      if(key==='systemPages')return systemPages(value);
      if(key==='privacyUsage'&&value==='read'){
        const raw=await control('PrivacyUsage.exe','read');
        return require('./privacy.cjs').summary(raw,catalog,findApp,pack);
      }
      if(key==='accessOptions')return accessOptions(value);
      if(key==='accessEditor'){
        const display=screen.getAllDisplays().find(d=>d.id===value);
        return !!display&&shade.openAccessEditor(display.id);
      }
      if(key==='toastOptions')return toastOptions(value);
      if(key==='noticeHistory')return notifications(owner,{action:'history',op:value?.op,token:value?.token});
      if(key==='clockFormat')return clockFormat(value);
      if(key==='network-icons')return require('./network-usage.cjs').icons(value,catalog||[],findApp);
      if(key==='app-browser'&&value?.action==='uninstall'){
        const entry=typeof value.id==='string'&&findApp(value.id);
        if(!owner.connected||entry?.canRemove!==true)return false;
        const opened=await confirmUninstall(owner,entry,{
          alive:()=>!closing&&owner.connected,
          ask:require('./settings-uninstall.cjs').ask
        });
        return opened?'started':'cancelled';
      }
      if(key==='app-browser')return installed(value);
      if(key==='typography'){
        if(!desktop||desktop.isDestroyed()||desktop.webContents.isCrashed())return false;
        desktop.webContents.send('dex',{typography:require('../src/typography.mjs').typography(value)});
        return true;
      }
      if(key==='comfort')return comfort.change(value);
      if(key==='darkSchedule')return darkSchedule.change(value);
      if(key==='taskbar')return taskbar.change(value);
      if(key==='motions')return motions.change(value);
      if(key==='touchTiming')return touchTiming.change(value);
      if(key==='edge')return !!bar&&showEdge(bar.displayId,true);
      if(key==='shortcuts')return value===undefined?{...dexKeys.status(),snip:globalShortcut.isRegistered('Super+Shift+S'),switcher:shortcutBound}:dexKeys.set(value);
      if(key==='account')return require('node:os').userInfo().username;
      if(preferencePage(key))return showPreferencePage(key);
    }
    return false;
  }
});
app.once('before-quit',preferences.stop);
async function openPreferences(){
  if(await preferences.open().catch(()=>false))return true;
  shellLog('Preferences not available, opening system page');
  return openSection('ms-settings:');
}
function launchEntry(id){
  const entry=findApp(id);
  const isSettings=id==='settings'||/^windows\.immersivecontrolpanel_/i.test(entry?.aumid||'');
  const cancel=workspaces.expect(isSettings?'settings':id);
  return Promise.resolve().then(()=>isSettings?openPreferences():id==='files'?fileManager.open():launchApp(id,packagedApps)).then(ok=>{
    if(!ok)cancel?.();
    return ok;
  },err=>{cancel?.();throw err});
}
let gpdJob=null;
const fileActivity=require('./file-activity.cjs').monitor(state=>{
  for(const win of BrowserWindow.getAllWindows()){
    if(!win.isDestroyed()&&!win.webContents.isDestroyed()&&(win===desktop||win.webContents.getURL().endsWith('#shade')))
      win.webContents.send('file-activity',state);
  }
},focusLive);
ipcMain.handle('android-shell:file-activity',(event,token,action)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||event.senderFrame!==event.sender.mainFrame||!win.isVisible()||!win.isFocused()||
    (win!==desktop&&(!shade.ownsOpen(win)||!['quick','expanded','notifications'].includes(win.kind))))return false;
  return fileManager.activityCommand(token,action);
});
const fileManager=require('./preferences.cjs')({
  activity:fileActivity,
  files:true,profile:app.getPath('userData'),timing:touchTiming.read,
  changed:()=>{if(!closing)updateRunning(currentWindow)},
  focus:focusLive,report:msg=>shellLog('Files '+msg),
  place:async(id,beside)=>{
    if(beside&&currentWindow===beside&&!(await splitPartner(beside))&&currentWindow===beside&&await placePair(beside,id,true))return true;
    const mode=(beside?workspaces.desk(beside):workspaces.active)?'deskpopup':beside?'popup':'full';
    const placed=await guardRequests.read('layout:'+mode+':'+id,()=>false);
    if(placed&&beside&&workspaces.desk(beside))workspaces.link([beside,id]);
    return placed;
  },
  dispatch:async(proc,method,key,value)=>{
    if(method==='pin-file')return pinFile(key);
    if(method==='files-moved')return pinFile.relocate(key);
    if(method==='key-layout')return keyLayout(key,value);
    if(method==='read-theme')return chosenTheme||storedTheme||'dark';
    return null;
  }
});
app.once('before-quit',fileManager.stop);
const homeFiles=require('./home-files.cjs')({safeStorage:require('electron').safeStorage,
  dialog:require('electron').dialog,shell,openDirectory:fileManager.directory});
const pinFile=require('./file-pins.cjs')({ipcMain,desktop:()=>desktop,homeFiles});
ipcMain.handle('android-shell:home-file',(event,action,arg)=>{
  if(!desktop||desktop.isDestroyed()||!desktop.isVisible()||event.sender!==desktop.webContents||
     event.senderFrame!==desktop.webContents.mainFrame)return null;
  return homeFiles(desktop,action,arg);
});
ipcMain.handle('android-shell:launch-app',(event,id)=>{
  if(id==='quick:gpd'){
    if(!gpdJob)gpdJob=control('GpdToolLauncher.exe','open').then(ok=>{
      if(!ok)dockNotice('Не удалось открыть GPD Tool');
      shellLog(ok?'GPD Tool foreground':'GPD Tool unavailable');
      return !!ok;
    }).finally(()=>{gpdJob=null});
    return gpdJob;
  }
  if(decodePair(id))return event.sender===desktop.webContents&&openPair(id);
  restorePair.cancel();
  return !!findApp(id)&&activateApp(id);
});
function accessOptions(value){
  if(value?.op==='read')return control('AccessOptions.exe','read');
  const {op,field,before,after}=value||{};
  if(op!=='set'||!['contact','sticky','toggle'].includes(field)||before===after||
     ![before,after].every(n=>Number.isInteger(n)&&n>=0&&n<=(field==='contact'?2:1)))return {status:'invalid'};
  return control('AccessOptions.exe',field,before+','+after);
}
ipcMain.handle('android-shell:preferences',(e,key,target)=>{
  if(key==='accessOptions'){
    const win=BrowserWindow.fromWebContents(e.sender);
    if(!win||e.senderFrame!==win.webContents.mainFrame||!win.isVisible()||
       (win!==desktop&&(!shade.ownsOpen(win)||!['quick','expanded','notifications'].includes(win.kind))))return null;
    if(target?.op==='set'&&!win.isFocused())return {status:'focus'};
    return accessOptions(target);
  }
  if(e.sender!==desktop.webContents||e.senderFrame!==desktop.webContents.mainFrame)return false;
  if(key==='display-off')return motions.sleepDisplay(desktop);
  if(key==='typography-update'){const value=require('../src/typography.mjs').typography(target);preferences.typography(value);fileManager.typography(value);return true}
  if(key==='palette-update'){const value=require('../src/palette.mjs').normalizePalette(target);preferences.palette(value);fileManager.palette(value);return true}
  if(key==='app-details'&&typeof target==='string'&&findApp(target))return preferences.reveal({appId:target});
  if(key==='return')return preferences.resume();
  if(key==='find'&&target==='system')return openSection('ms-settings:');
  if(key==='find'&&localSetting(target))return preferences.reveal(target);
  return false;
});
function pairDevice(){
  const wizard=path.join(process.env.SystemRoot,'System32','DevicePairingWizard.exe');
  const fallback=()=>openSection('ms-settings:bluetooth');
  if(!fs.existsSync(wizard))return fallback();
  return shell.openPath(wizard).then(err=>err?fallback():true,fallback);
}
ipcMain.handle('android-shell:open-settings',(event,key,source)=>{
  if(key==='pairDevice')return pairDevice();
  if(key==='notifications')return preferences.reveal(typeof source==='string'&&/^[a-f0-9]{20}$/.test(source)?{toastSource:source}:key);
  if(key==='record')return event.senderFrame===event.sender.mainFrame&&recorder.open();
  if(key==='windowsNative')return openSection('ms-settings:');
  const destination=quickTarget(key,source);
  if(destination)return preferences.reveal(destination).catch(()=>false).then(ok=>{
    if(!ok)dockNotice('Не удалось открыть настройки');
    return ok;
  });
  if(!Object.hasOwn(settings,key))return false;
  if(key==='system')return openPreferences();
  if(key==='secondDisplay')return openSection('ms-settings-connectabledevices:devicediscovery');
  return openSection('ms-settings:'+settings[key]);
});
ipcMain.handle('android-shell:exit',()=>{shellLog('exit button');app.quit();});
const dexKeys=require('./dex-keys.cjs')({
  file:path.join(app.getPath('userData'),'dex-keys.json'),keys:globalShortcut,
  allowed:!windowed&&process.argv.includes('--android-shell'),
  ready:()=>shown&&readyPanel&&!closing&&!desktop.isDestroyed(),
  run:action=>navigateShell(null,action),report:shellLog
});
const shortcut='Control+Alt+F10';
let shortcutBound=false, shortcutRetry;
function bindSwitch(attempt=0){
  if(windowed||!process.argv.includes('--android-shell')||shortcutBound)return;
  // A direct shortcut can launch Electron just before the Windows tray releases F10.
  try{
    shortcutBound=globalShortcut.register(shortcut,()=>{
      if(!shown||!readyPanel||process.uptime()<1.5)return;
      shellLog('hotkey pressed');
      app.quit();
    });
  }catch{}
  if(!shortcutBound&&attempt<8){
    shortcutRetry=setTimeout(()=>bindSwitch(attempt+1),350);
  }else{
    shellLog(shortcutBound?'Ctrl+Alt+F10 ready':'hotkey busy');
  }
}
app.once('will-quit',()=>{
  darkSchedule.stop();comfort.stop();focusMode.stop();
  dexKeys.stop();clearTimeout(shortcutRetry);clearTimeout(settingsMonitor);settingsEpoch++;
  if(shortcutBound)globalShortcut.unregister(shortcut);
  if(!app.isPackaged&&!windowed&&!login&&desktop&&process.argv.includes('--android-shell')){
    const host=path.join(hostDir,'GalaxyShell.exe');
    const installed=fs.existsSync(host);
    const helper=spawn(installed?host:path.join(__dirname,'../native/AndroidSwitch.exe'),[installed?'--tray':'--quick'],{windowsHide:false,detached:true,stdio:'ignore'});
    helper.on('error',()=>{});helper.unref();
  }
});
ipcMain.handle('android-shell:shutdown',async(event,action)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  if(!win||(win!==desktop&&!shade.ownsOpen(win)))return false;
  return require('./power.cjs')(win,action,require('electron').dialog,execFile);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(desktop) showDesktop('home');});
  app.whenReady().then(()=>{
    create();if(smoke)return;
    bindSwitch();if(!windowed)snip.bind();dexKeys.start();
    if(!windowed){
      const power=require('electron').powerMonitor;
      power.on('resume',darkSchedule.tick);
      power.on('unlock-screen',darkSchedule.tick);
      power.on('resume',comfort.tick);
      power.on('unlock-screen',comfort.tick);
      power.on('resume',focusMode.tick);
      power.on('unlock-screen',focusMode.tick);
      darkSchedule.start();comfort.start();focusMode.tick();
    }
  });
}
