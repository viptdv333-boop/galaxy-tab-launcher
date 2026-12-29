// Runs only as a launcher child. No independent startup or user file access.
const {app,BrowserWindow,ipcMain,screen}=require('electron');
const path=require('node:path');
const {execFile}=require('node:child_process');
const homePage=require('./preference-pages.cjs');
if(!process.send||!process.connected||!path.isAbsolute(process.argv[2]||''))process.exit(1);
app.setPath('userData',process.argv[2]);
require('./locale-store.cjs')({app,ipcMain,BrowserWindow});
app.setName('Настройки');
let win,seq=0;
const waiting=new Map();
const get=(method,args)=>new Promise(resolve=>{
  const n=++seq;
  // A native confirmation can remain open until the user answers it.
  const modal=(method==='preferences'&&args[0]==='app-browser'&&args[1]?.action==='uninstall')||
    (method==='vpn'&&args[0]==='tun-set');
  const timer=modal?null:setTimeout(()=>finish(null),32000);
  function finish(value){clearTimeout(timer);waiting.delete(n);resolve(value)}
  waiting.set(n,finish);
  if(process.connected)process.send({seq:n,method,args},err=>{if(err)finish(null)});
  else finish(null);
});
// Windows grants the foreground process permission to transfer focus. Request
// this from Settings while it still owns the tap. The target comes exclusively
// from our private parent, never from the renderer or the selected row.
let handingOff=false;
async function handoffTarget(target){
  if(!/^\d+-\d+$/.test(target)||!win||win.isDestroyed()||!win.isFocused())return false;
  const source=win.getNativeWindowHandle().readBigUInt64LE().toString();
  return new Promise(resolve=>execFile(path.join(__dirname,'../native/WindowSwitch.exe'),
    ['return',String(process.pid),source,target],{windowsHide:true,timeout:1800},err=>resolve(!err)));
}
async function openHomePage(key){
  if(handingOff||!win?.isFocused())return false;
  handingOff=true;
  try{
    const target=await get('preferences-desktop',[]);
    const ok=await handoffTarget(target);
    return ok&&await get('preferences',[key]);
  }finally{handingOff=false}
}
process.once('disconnect',()=>app.quit());
process.on('message',data=>{
  if(data.seq)return waiting.get(data.seq)?.(data.answer);
  if(data.removalPrompt)return require('./settings-uninstall.cjs').answer(process,win,data,require('electron').dialog);
  if(!win||win.isDestroyed())return;
  if(typeof data.keyAuto==='boolean')win.webContents.send('dex',{keyAuto:data.keyAuto});
  if(data.systemTarget&&win.isFocused()&&!handingOff)handoffTarget(data.systemTarget).catch(()=>{});
  if(data.back&&win.isFocused())win.webContents.send('dex','back');
  if(data.appsChanged)win.webContents.send('dex',{appsChanged:true});
  if(data.findSetting)win.webContents.send('dex',{findSetting:data.findSetting});
  if(data.touchTiming)win.webContents.send('touch-timing',data.touchTiming);
  if(data.typography)win.webContents.send('dex',{typography:data.typography});
  if(data.palette)win.webContents.send('dex',{palette:data.palette});
  if(data.focusMode)win.webContents.send('dex',{focusMode:data.focusMode,focusDone:data.finished});
  if(data.comfort)win.webContents.send('dex',{comfortChanged:true});
  if(data.theme)win.webContents.send('dex',{theme:data.theme});
  if(data.fallback)win.webContents.send('dex',{caption:true});
  if(data.fallback||data.raise){win.show();win.focus()}
});
const shots=require('./shot-options.cjs')(path.dirname(process.argv[2]),app.getPath('pictures'),async current=>{
  if(!win||win.isDestroyed()||!win.isVisible())return null;
  const result=await require('electron').dialog.showOpenDialog(win,{
    title:'Папка для снимков экрана',defaultPath:current,buttonLabel:'Выбрать',
    properties:['openDirectory','createDirectory','dontAddToRecent']
  });
  return result.canceled?null:result.filePaths[0];
});
for(const method of ['key-layout','read-theme','theme','connections','vpn','controls','open-settings','preferences']){
  ipcMain.handle('android-shell:'+method,(event,...args)=>{
    if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)return null;
    if(method==='vpn'&&args[0]==='tun-set'&&(!win.isVisible()||!win.isFocused()))return null;
    if(method==='connections'&&args[0]==='unpair'&&(!win.isVisible()||!win.isFocused()))return null;
    if(method==='preferences'&&args[0]==='accessEditor'){
      if(!win.isVisible()||!win.isFocused())return false;
      return get(method,['accessEditor',screen.getDisplayMatching(win.getBounds()).id]);
    }
    if(method==='preferences'&&args[0]==='app-browser'&&args[1]?.action==='uninstall'&&(!win.isVisible()||!win.isFocused()))return false;
    if(method==='preferences'&&args[0]==='systemPages'&&args[1]==='scan'&&(!win.isVisible()||!win.isFocused()))return {error:'focus'};
    if(method==='preferences'&&args[0]==='focusMode'&&!['read','system','apps'].includes(args[1]?.op)&&!win.isFocused())return {error:'focus'};
      if(method==='preferences'&&['toastOptions','accessOptions'].includes(args[0])&&args[1]?.op==='set'&&!win.isFocused())return {status:'focus'};
      if(method==='preferences'&&homePage(args[0]))return openHomePage(args[0]);
    if(method==='preferences'&&args[0]==='screenshots')return shots.change(args[1]);
    return get(method,args);
  });
}
app.whenReady().then(async()=>{
  win=new BrowserWindow({show:false,frame:false,roundedCorners:true,resizable:true,autoHideMenuBar:true,
    icon:path.join(__dirname,'settings.png'),width:740,height:532,minWidth:300,minHeight:245,title:'Настройки',backgroundColor:'#060608',
    webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
  const wc=win.webContents;
  const signal=data=>{if(!wc.isDestroyed())wc.send('dex',data)};
  const care=require('./device-care.cjs')({
    focused:()=>!win.isDestroyed()&&win.isVisible()&&win.isFocused(),
    choose:async root=>{
      const result=await require('electron').dialog.showOpenDialog(win,{
        title:'Выберите папку на диске '+root,defaultPath:root,properties:['openDirectory','dontAddToRecent'],
        buttonLabel:'Анализировать'
      });
      return result.canceled?null:result.filePaths[0];
    },
    copy:value=>require('electron').clipboard.writeText(value)
  });
  ipcMain.handle('android-shell:device-care',(event,action,arg)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    return care.care(action,arg);
  });
  app.once('before-quit',care.cancel);
  const power=require('./energy.cjs')();
  const switchControl=require('./quick-control.cjs')(target=>target===win);
  let timeoutWrite=false;
  ipcMain.handle('android-shell:quick-state',async(event,op,value)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    if(op==='read')return get('quick-state',['read']);
    const active=()=>!win.isDestroyed()&&win.isVisible()&&win.isFocused();
    if(op==='accesspoint'){
      if(value!=='read'&&(typeof value!=='boolean'||!active()||timeoutWrite))return null;
      if(value!=='read')timeoutWrite=true;
      try{
        return await new Promise(resolve=>execFile(path.join(__dirname,'../native/QuickState.exe'),
          ['accesspoint',value==='read'?'read':value?'1':'0'],{windowsHide:true,timeout:4000},(err,out)=>{
            try{resolve(err?null:JSON.parse(out))}catch{resolve(null)}
          }));
      }finally{if(value!=='read')timeoutWrite=false}
    }
    if(!active())return null;
    if(op==='airplane'&&typeof value==='boolean')return switchControl(op,value,win);
    if(op==='hotspot')return get('quick-state',[op,value]);
    return null;
  });
  ipcMain.handle('android-shell:energy',(event,action,...args)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    if(action==='read'||action==='history')return power(action);
    if(!win.isFocused()||!win.isVisible())return null;
    if(action==='saver')return typeof args[0]==='boolean'?switchControl('saver',args[0],win):null;
    return power(action,...args);
  });
  ipcMain.handle('android-shell:projection',(event,action)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    if(action!=='read'&&(!win.isVisible()||!win.isFocused()))return null;
    return get('projection',[action]);
  });
  const zoneAccess=require('./clock.cjs').zoneAccess(()=>!win.isDestroyed()&&win.isVisible()&&win.isFocused());
  ipcMain.handle('android-shell:date-time',(event,action,id)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    return zoneAccess(action,id);
  });
  wc.on('did-finish-load',async()=>{
    const format=await get('preferences',['clockFormat']);
    if(!wc.isDestroyed()&&typeof format?.h24==='boolean')wc.send('clock-format',format.h24);
  });
  const peripherals=require('./peripherals.cjs')(()=>!win.isDestroyed()&&win.isVisible()&&win.isFocused());
  ipcMain.handle('android-shell:peripherals',(event,action,id)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    return peripherals(action,id);
  });
  win.hookWindowMessage(0x001e,()=>signal({timeChanged:true}));
  let deviceTimer;
  win.hookWindowMessage(0x0219,()=>{
    clearTimeout(deviceTimer);
    deviceTimer=setTimeout(()=>signal({devicesChanged:true}),600);
  });
  win.once('closed',()=>clearTimeout(deviceTimer));
  const traffic=require('./network-usage.cjs')();
  ipcMain.handle('android-shell:network-usage',(event,id,days)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    if(id===null){traffic.stop();return null}
    return traffic.read(id,days);
  });
  app.on('before-quit',traffic.stop);
  wc.on('render-process-gone',traffic.stop);
  const pointer=require('./pointer-settings.cjs')(()=>!win.isDestroyed()&&win.isVisible()&&win.isFocused());
  ipcMain.handle('android-shell:pointer-settings',(event,key,value)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    return pointer(key,value);
  });
  const audio=require('./audio-settings.cjs')();
  ipcMain.handle('android-shell:audio-settings',(event,action,id,value)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame||!win.isVisible()&&action!=='read')return null;
    return audio.request(action,id,value);
  });
  app.on('before-quit',audio.stop);
  const modes=require('./displays.cjs')((id,result)=>signal({displayEnd:id,result}));
  ipcMain.handle('android-shell:displays',(event,action,data)=>{
    if(event.sender!==wc||event.senderFrame!==wc.mainFrame)return null;
    if((action==='preview'||action==='keep')&&(!win.isFocused()||!win.isVisible()))return {error:'focus'};
    return modes(action,data);
  });
  for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,()=>signal({displaysChanged:true}));
  wc.on('render-process-gone',modes.stop);
  app.on('before-quit',modes.stop);
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  win.on('app-command',(e,cmd)=>{if(cmd==='browser-backward'){e.preventDefault();wc.send('dex','back')}});
  win.on('closed',()=>app.quit());
  ipcMain.handle('android-shell:preferences-close',event=>{if(event.sender===wc)win.close()});
  await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'preferences'});
  win.showInactive();
  process.send({handle:win.getNativeWindowHandle().readBigUInt64LE().toString()});
}).catch(()=>app.quit());
