const {app,BrowserWindow,ipcMain,shell,screen,nativeImage}=require('electron');
const path=require('node:path');
const {fileWindowLimit}=require('../src/appPairs.mjs');
if(!process.connected||!path.isAbsolute(process.argv[2]||''))process.exit(1);
app.setPath('userData',process.argv[2]);app.setName('Мои файлы');
require('./locale-store.cjs')({app,ipcMain,BrowserWindow});
let seq=0,exiting=false,creating=false,writing=false;
const views=new Map();
const requests=new Map();
function ask(method,...args){
  return new Promise(resolve=>{
    if(!process.connected)return resolve(null);
    const id=++seq;
    const finish=value=>{clearTimeout(timer);requests.delete(id);resolve(value)};
    const timer=setTimeout(()=>finish(null),method==='files-moved'?14000:6000);
    requests.set(id,finish);process.send({method,args,seq:id},err=>{if(err)finish(null)});
  });
}
const care=require('./device-care.cjs')({});
function folders(){
  const folders={downloads:'Загрузки',documents:'Документы',pictures:'Изображения',music:'Музыка',videos:'Видео',desktop:'Рабочий стол',home:'Личная папка'};
  return Object.entries(folders).map(([type,name])=>({file:app.getPath(type),name,meta:{place:type}}));
}
const library=require('./file-library.cjs')({folders,history:path.join(app.getPath('appData'),'Microsoft','Windows','Recent'),resolve:link=>shell.readShortcutLink(link)});
async function roots(){
  const places=folders();
  const disks=(await care.care('summary'))?.disks||[];
  return [...places,...disks.map(d=>({file:d.root,name:(d.label||'Диск')+' ('+d.root.slice(0,2)+')',
    meta:{place:d.removable?'usb':'drive',total:d.total,free:d.available}}))];
}
const stars=require('./file-stars.cjs')({file:path.join(app.getPath('userData'),'favorites.bin'),secure:require('electron').safeStorage});
let edits=Promise.resolve();
function enqueue(fn){
  const task=edits.then(fn);
  edits=task.catch(()=>{});
  return task;
}
const shared={
  read:()=>enqueue(()=>stars.read()),
  set:(...args)=>enqueue(()=>stars.set(...args)),
  relocate:changes=>enqueue(()=>stars.relocate(changes))
};
function post(msg){if(process.connected)process.send(msg,()=>{})}
function hit(x,y){
  return new Promise(resolve=>{
    const p=screen.dipToScreenPoint({x,y});
    require('node:child_process').execFile(path.join(__dirname,'../native/TabletMove.exe'),
      ['hit',String(p.x),String(p.y)],{windowsHide:true,timeout:2000},(e,out)=>resolve(e?null:views.get(out.trim())));
  });
}
// Ask only the window identified by the native hit test. Its renderer
// can identify a row by opaque ID, never choose a filesystem path.
function hitFolder(view,x,y){
  if(view.probe)return Promise.resolve(null);
  const bounds=view.win.getContentBounds(),zoom=view.win.webContents.getZoomFactor();
  const token=++seq;
  return new Promise(resolve=>{
    const finish=value=>{clearTimeout(timer);view.probe=null;resolve(value)};
    const timer=setTimeout(()=>finish(null),1450);
    view.probe={token,finish};
    view.signal({fileProbe:{token,x:(x-bounds.x)/zoom,y:(y-bounds.y)/zoom}});
  });
}
async function transfer(source,rows,x,y){
  if(Math.abs(x)>100000||Math.abs(y)>100000)return false;
  const target=await hit(x,y);
  if(!source.focused()||!target||target===source||!target.win.isVisible()||target.win.isMinimized()||target.closing)return false;
  const hitRow=await hitFolder(target,x,y);
  if(!hitRow?.at||!source.focused()||target.win.isDestroyed()||target.closing||
     !target.win.isVisible()||target.win.isMinimized())return false;
  const offer=target.files.receive(rows,mode=>source.signal({fileDelivered:mode}),hitRow);
  if(!offer)return false;
  target.win.focus();target.signal({fileOffer:offer});
  return true;
}
function owner(e){
  const view=[...views.values()].find(v=>!v.win.isDestroyed()&&v.win.webContents===e.sender);
  return view&&e.senderFrame===e.sender.mainFrame?view:null;
}
for(const method of ['key-layout','read-theme'])ipcMain.handle('android-shell:'+method,(e,...args)=>owner(e)?ask(method,...args):null);
ipcMain.handle('android-shell:field-edit',(e,action)=>{
  if(!owner(e)?.focused()||!['copy','cut','paste'].includes(action))return false;
  e.sender[action]();return true;
});
ipcMain.handle('android-shell:tablet-files',async(e,msg)=>{
  const view=owner(e);
  if(!view||exiting||view.closing||!msg||msg.action==='path')return null;
  if(msg.action==='drop-hit'){
    if(!view.probe||view.probe.token!==msg.token)return false;
    view.probe.finish({at:msg.at,target:msg.target});return true;
  }
  const {files,win}=view;
  if(msg.action==='cancel')return {ok:view.activity.stop()};
  if(msg.action==='close'){if(view.focused())win.close();return null}
  if(msg.action==='requested'){
    if(!view.location||files.busy())return {error:'busy'};
    msg=view.location===':recycle'?{action:'recycle'}:{action:'path',name:view.location};view.location=null;
  }
  const write=['create','trash','place','rename','accept','bin-confirm','zip','unzip'].includes(msg.action);
  if(write&&writing){if(msg.action==='accept')files.decline(msg.offer);return {error:'busy'}}
  if(write)writing=true;
  try{return await files.request(msg)}
  finally{
    if(msg.action==='accept')files.decline(msg.offer);
    if(write){view.activity.end();writing=false}
    if(view.closing&&!files.busy()&&!win.isDestroyed())win.close();
  }
});
process.on('message',msg=>{
  if(msg.seq)return requests.get(msg.seq)?.(msg.answer);
  if(msg.another){
    create(null,null,true).then(ok=>{if(!ok)post({refused:true})});
    return;
  }
  for(const [handle,view] of views){
    if(msg.handle&&handle!==msg.handle)continue;
    const {win,signal,focused}=view;
    if(win.isDestroyed())continue;
    if(msg.cancelActivity){view.activity.cancel(msg.cancelActivity);return}
    if(msg.directory){view.location=msg.directory;signal({folderRequested:true});return}
    if(msg.touchTiming)win.webContents.send('touch-timing',msg.touchTiming);
    if(msg.back&&focused())signal('back');
    if(msg.theme||msg.palette||msg.typography||typeof msg.keyAuto==='boolean')signal(msg);
    if(msg.fallback||msg.raise){win.show();win.focus();return}
  }
});
process.once('disconnect',()=>{
  exiting=true;
  for(const {win} of views.values())if(!win.isDestroyed())win.close();
  if(!views.size)app.quit();
});
async function create(location,beside,another=false){
  if(exiting||creating||views.size>=fileWindowLimit)return false;
  creating=true;
  try{
  const win=new BrowserWindow({show:false,frame:false,roundedCorners:true,resizable:true,width:920,height:620,minWidth:320,minHeight:260,
    title:'Мои файлы',backgroundColor:'#121214',autoHideMenuBar:true,
    webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
  win.setMenu(null);
  const wc=win.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));wc.on('will-navigate',e=>e.preventDefault());
  win.on('page-title-updated',e=>e.preventDefault());
  win.on('app-command',(e,cmd)=>{if(cmd==='browser-backward'){e.preventDefault();signal('back')}});

  const handle=win.getNativeWindowHandle().readBigUInt64LE().toString();
  const signal=data=>{if(!win.isDestroyed())wc.send('dex',data)};
  const focused=()=>!win.isDestroyed()&&win.isFocused()&&win.isVisible()&&!exiting&&!view.closing;
  const view={win,signal,focused,location,closing:false};
  const activity=view.activity=require('./file-activity.cjs').writer(handle,signal,post,()=>files.stop());
  const files=require('./tablet-files.cjs')({roots,focused,library,recycle:require('./recycle-bin.cjs'),stars:shared,
  thumbnail:async file=>{
    const image=await nativeImage.createThumbnailFromPath(file,{width:144,height:144});
    if(image.isEmpty())return null;
    return image.toDataURL();
  },
  newWindow:dir=>create(dir,handle),drop:(rows,x,y)=>transfer(view,rows,x,y),
  pin:file=>ask('pin-file',file),moved:changes=>ask('files-moved',changes),
  open:file=>require('./file-open.cjs')(shell,file),
  openWith:(file,mode)=>require('./file-open.cjs')(shell,file,mode),trash:file=>shell.trashItem(file),
  explore:folder=>new Promise(resolve=>{
    const p=require('node:child_process').spawn(path.join(process.env.SystemRoot,'explorer.exe'),[folder],
      {detached:true,stdio:'ignore'});
    p.once('error',()=>resolve(false));p.once('spawn',()=>{p.unref();resolve(true)});
  }),progress:activity.update});

  view.files=files;views.set(handle,view);
  win.on('focus',()=>post({active:handle}));
  win.on('close',e=>{if(files.busy()){e.preventDefault();view.closing=true;activity.stop();files.stop();signal({fileStopping:true})}});
  win.on('closed',()=>{
    view.probe?.finish(null);
    activity.end();views.delete(handle);post({removed:handle});
    if(!views.size)app.quit();
  });
  try{await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'files'})}
  catch{if(!win.isDestroyed())win.destroy();return false}
  if(exiting||win.isDestroyed())return false;
  win.showInactive();post({handle,beside,another});
  if(location)signal({folderRequested:true});
  return true;
  }finally{creating=false}
}
app.whenReady().then(()=>create());
