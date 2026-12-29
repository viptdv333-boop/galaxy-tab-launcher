const path=require('node:path'),fs=require('node:fs/promises');
const {execFile}=require('node:child_process');
const shotText=require('./shot-text.cjs');
const {grab,save,region,withoutBars}=require('./screenshot.cjs');
async function outputStamp(file){
  if(!file)return null;
  try{
    const {size,mtimeMs,ino}=await fs.lstat(file);
    return {path:file,size,mtimeMs,ino};
  }catch{return null;}
}
function photo(s,copied){
  const {width,height}=s.image.getSize();
  return {url:s.image.toDataURL(),saved:!!s.file,copied,scrollable:!!s.scroll,width,height,steps:s.steps||0};
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
module.exports=function({layout,shellLog,shade,ensureSettingsHost,monitorSettings,
  readOptions=async()=>({}),beforeGrab=()=>false,insets=()=>({}),electron=require('electron'),read=grab,scrollCapture=require('./scroll.cjs').capture(electron)}){
  const {BrowserWindow,ipcMain,app,screen,globalShortcut,nativeImage,shell,dialog}=electron;
  let active=null,starting=false,bound=false,retry;
  const shortcut='Super+Shift+S';
  function dismiss(){
    if(!active)return false;
    const old=active;active=null;
    old.reader?.abort();clearTimeout(old.expire);
    if(!old.win.isDestroyed())old.win.destroy();
    return true;
  }
  function resize(s,mode){
    const b=s.display.bounds;
    // The frozen bitmap includes the last row of the monitor. Its selection
    // surface must match it even when the live dock is currently visible.
    const bottom=mode==='select'?b.y+b.height:layout(s.display).y;
    const small=mode==='tools',sheet=['tag','share','trash'].includes(mode);
    const width=Math.min(b.width,small?(s.scroll||s.steps?504:444):sheet?438:b.width);
    const height=Math.min(bottom-b.y,small?94:mode==='tag'&&s.typing?500:sheet?220:bottom-b.y);
    clearTimeout(s.expire);
    if(mode!=='text'){s.reader?.abort();s.reader=null;}
    s.mode=mode;
    s.win.setBounds({width,height,x:b.x+Math.round((b.width-width)/2),y:bottom-height});
    s.win.setFocusable(!small);
    if(small)s.win.showInactive();
    else {s.win.show();s.win.focus();}
    s.win.moveTop();
  }
  async function begin(display){
    if(starting||active?.busy)return;
    starting=true;
    try{
      const previous=dismiss();
      const hiddenDock=beforeGrab(display);
      if(shade.dismiss()||previous||hiddenDock)await delay(125);
      const options=await readOptions();
      const bars=options.hideBars?insets(display):null;
      const image=await read(display,electron);
      const win=new BrowserWindow({...display.bounds,frame:false,show:false,resizable:false,movable:false,
        fullscreenable:false,maximizable:false,minimizable:false,enableLargerThanScreen:true,
        skipTaskbar:true,hasShadow:false,transparent:true,backgroundColor:'#00000000',thickFrame:false,
        webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.cjs')}});
      const s=active={win,display,image,options,bars,mode:'select',file:null,busy:false};
      win.setMenu(null);
      win.setAlwaysOnTop(true,'screen-saver');
      win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      win.webContents.on('will-navigate',e=>e.preventDefault());
      win.on('closed',()=>{s.reader?.abort();if(active===s)active=null;clearTimeout(s.expire);});
      win.webContents.on('render-process-gone',()=>{if(active===s)dismiss()});
      win.on('blur',()=>{if(s.mode==='select'&&active===s&&!s.busy)dismiss()});
      s.expire=setTimeout(()=>{if(active===s&&!win.isVisible())dismiss()},8000);
      await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'snip'});
    }catch(e){
      dismiss();shellLog('Snip failed '+e.message);
      dialog.showErrorBox('Ножницы','Не удалось получить изображение экрана. Повторите попытку.');
    }finally{starting=false;}
  }
  function bind(){
    if(bound)return;
    clearTimeout(retry);
    try{bound=globalShortcut.register(shortcut,()=>begin(screen.getDisplayNearestPoint(screen.getCursorScreenPoint())))}catch(e){shellLog('Snip shortcut '+e.message)}
    if(bound)shellLog('Win+Shift+S ready');
    else retry=setTimeout(bind,1700);
  }
  app.once('will-quit',()=>{clearTimeout(retry);if(bound)globalShortcut.unregister(shortcut);dismiss()});
  ipcMain.handle('android-shell:snip',async(event,action,arg)=>{
    const s=active;
    if(!s||s.win.webContents!==event.sender)return;
    if(action==='close'){dismiss();return}
    if(action==='source')return {url:s.image.toDataURL(),height:s.display.bounds.height};
    if(action==='keyboard'&&s.mode==='tag'){
      s.typing=arg===true;resize(s,'tag');return true;
    }
    if(action==='view'&&['select','tools','edit','tag','share','trash','preview','text'].includes(arg)){
      if(arg==='select'&&s.mode!=='select')return;
      if(arg==='text'&&!['preview','tools','text'].includes(s.mode))return;
      resize(s,arg);return true;
    }
    if(s.busy)return false;
    if(action==='recognize'&&s.mode==='text'){
      if(s.reader)return false;
      const language=arg||'auto';
      if(s.ocr&&(language==='auto'||language===s.ocr.language))return s.ocr;
      if(language!=='auto'&&!s.ocr?.languages?.includes(language))return false;
      const job=s.reader=new AbortController();
      try{
        const data=await shotText.extract(s.image,language,job.signal);
        if(active!==s||job.signal.aborted||s.reader!==job)return false;
        if(!data.error)s.ocr=data;
        return data;
      }catch{return {error:'failed'}}
      finally{if(s.reader===job)s.reader=null}
    }
    s.busy=true;
    try{
      if(action==='copy-text'&&s.mode==='text'&&!s.reader){
        const text=shotText.selected(s.ocr,arg);
        if(!text)return false;
        await electron.clipboard.writeText(text);
        return true;
      }
      if(action==='scroll'&&s.mode==='tools'&&s.scroll){
        const step=await scrollCapture.step(s,()=>active===s&&!s.win.isDestroyed());
        if(active!==s)return false;
        if(step.status!=='ok'){
          s.scroll=null;
          return {status:step.status};
        }
        const result=await save(step.image,electron,fs,s.stamp,s.options);
        s.ocr=null;s.image=step.image;s.scroll=step.scroll;s.steps++;
        s.file=result.file;s.stamp=await outputStamp(s.file);
        return {status:'ok',...photo(s,result.copied)};
      }
      if(action==='cut'||action==='save'){
        let image,probe;
        if(action==='cut'&&s.mode==='select'){
          const size=s.image.getSize();
          const selected=region(size,arg);
          const rect=s.bars?withoutBars(selected,size,s.display,s.bars):selected;
          image=arg||s.bars?s.image.crop(rect):s.image;
          s.win.hide();
          if(s.options.toolbar!==false)probe=scrollCapture.probe(s.display,size,rect).catch(()=>null);
        }else if(action==='save'&&s.mode==='edit'&&typeof arg==='string'&&arg.startsWith('data:image/png;base64,')&&arg.length<100000000){
          image=nativeImage.createFromDataURL(arg);
        }
        if(!image||image.isEmpty())throw Error('Empty image');
        const replace=action==='save'&&s.options.original===false?s.stamp:null;
        const result=await save(image,electron,fs,replace,s.options);
        const scroll=await probe;
        s.scroll=scroll?{...scroll,last:image.toBitmap()}:null;
        s.steps=0;
        s.ocr=null;s.image=image;s.file=result.file;s.stamp=await outputStamp(s.file);
        const size=image.getSize();
        shellLog('Snip '+size.width+'x'+size.height+' '+result.message);
        // Keep the toolbar available for recovery when the folder is offline.
        if(s.options.toolbar===false&&result.file)return {done:true};
        return photo(s,result.copied);
      }
      if(action==='copy'){
        const png=new Blob([s.image.toPNG()],{type:'image/png'});
        await electron.clipboard.write([new electron.ClipboardItem({'image/png':png})]);
        return true;
      }
      if(action==='export'){
        const ext=s.options.format==='jpg'?'jpg':'png';
        const filters=[{name:'PNG',extensions:['png']},{name:'JPEG',extensions:['jpg','jpeg']}];
        const {canceled,filePath}=await dialog.showSaveDialog(s.win,{defaultPath:'Screenshot.'+ext,filters:ext==='jpg'?filters.reverse():filters});
        if(canceled)return false;
        if(!/\.(png|jpe?g)$/i.test(filePath))throw Error('Invalid extension');
        await fs.writeFile(filePath,/\.jpe?g$/i.test(filePath)?s.image.toJPEG(94):s.image.toPNG());return true;
      }
      if(!s.file)return false;
      const current=await outputStamp(s.file);
      if(!current||!s.stamp||['ino','size','mtimeMs'].some(k=>current[k]!==s.stamp[k]))return false;
      if(action==='trash'&&s.mode==='trash'){
        await shell.trashItem(s.file);dismiss();return true;
      }
      if(action==='tag'&&s.mode==='tag'){
        const tag=String(arg).trim().replace(/^#+/,'').replace(/[^\p{L}\p{N}_ -]/gu,'').slice(0,40).trim();
        if(!tag)return false;
        const dest=s.file.replace(/(?: #.*)?\.(png|jpg)$/i,' #'+tag+'.$1');
        if(dest!==s.file){
          if(await outputStamp(dest))return false;
          await fs.rename(s.file,dest);
        }
        s.file=dest;if(s.stamp)s.stamp.path=dest;return true;
      }
      if(action==='share'&&s.mode==='share'){
        await ensureSettingsHost();
        const ok=await new Promise(resolve=>{
          const child=execFile(path.join(__dirname,'../native/ShareShot.exe'),[s.file],{windowsHide:true,timeout:120000},err=>{monitorSettings();resolve(!err)});
          child.stdout.once('data',data=>resolve(data.toString().includes('ready')));
        });
        if(ok&&active===s)dismiss();
        return ok;
      }
    }catch(e){if(action==='cut'&&active===s)resize(s,'select');if(action==='share')monitorSettings();shellLog('Snip '+action+' '+(e.code||e.name));return e.code==='BARS_ONLY'?{barsOnly:true}:false}
    finally{s.busy=false;}
  });
  function back(){
    if(!active)return false;
    if(active.mode==='select'||active.mode==='tools')return dismiss();
    active.win.webContents.send('dex',{snipBack:true});
    return true;
  }
  return {begin,bind,dismiss,back};
};
