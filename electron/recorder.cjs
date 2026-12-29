const {app,BrowserWindow,desktopCapturer,ipcMain,screen,shell,session}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');

const page=path.join(__dirname,'record.html');
const location=pathToFileURL(page).href;
const channel='galaxy-recorder';
const touches=require('./record-touch.cjs');
async function sourceFor(display){
  const list=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:0,height:0}});
  return list.find(s=>s.display_id===String(display.id))||
    (list.length===1&&!list[0].display_id&&screen.getAllDisplays().length===1?list[0]:null);
}
module.exports=function recorder({folder=path.join(app.getPath('videos'),'Screen recordings'),source=sourceFor,light=()=>false,touchSource=touches.connect,changed=()=>{}}={}){
  let current;
  const options=require('./record-options.cjs')(app.getPath('userData'),folder,async start=>{
    const {win}=current;
    const result=await require('electron').dialog.showOpenDialog(win,{
      title:'Папка для записей экрана',defaultPath:start,buttonLabel:'Выбрать',
      properties:['openDirectory','createDirectory','dontAddToRecent']
    });
    return result.canceled||win.isDestroyed()?null:result.filePaths[0];
  });
  const valid=r=>current===r&&!r.win.isDestroyed();
  // No frames, paths or device data cross into the launcher. Publish only
  // observed transitions. The renderer clocks run locally between events.
  function status(){
    const state=current?.live;
    if(!state||!valid(current)||current.final||current.timeout)return null;
    const {token,paused,elapsed,since}=state;
    return {token,paused,elapsed:elapsed+(paused?0:performance.now()-since)};
  }
  function clearLive(r){
    if(!r.live)return;
    r.live=null;
    if(current===r)changed(null);
  }
  function command(token,action){
    const r=current,state=status();
    if(!state||token!==state.token||!r.recording||r.failed||r.win.webContents.isDestroyed())return false;
    if(action!=='stop'&&action!==(state.paused?'resume':'pause'))return false;
    // Ignore double taps even when a state change is in flight. A late
    // message can never resume the next capture or start a new recording.
    if(r.live.sent&&performance.now()-r.live.sent<1250)return false;
    r.live.sent=performance.now();
    r.win.webContents.send(channel,'control',{action,revision:r.live.revision});
    return true;
  }
  function release(r){
    const end=r.endTouches;r.endTouches=null;end?.();
  }
  function track(r){
    if(!valid(r)||!r.recording||!r.touchBox||!r.captureTaps||r.endTouches||r.final||r.timeout||r.drawing)return;
    const wc=r.win.webContents,box=r.touchBox;
    const isLive=()=>valid(r)&&!wc.isDestroyed()&&r.recording&&!r.final&&!r.timeout&&!r.drawing&&r.captureTaps;
    r.endTouches=touchSource(box,points=>{
      if(!isLive())return;
      const panel=screen.dipToScreenRect(r.win,r.win.getBounds());
      const visible=points.filter(p=>{
        const x=box.x+p.x*box.width,y=box.y+p.y*box.height;
        return x<panel.x||y<panel.y||x>=panel.x+panel.width||y>=panel.y+panel.height;
      });
      if(visible.length)wc.send(channel,'touch',visible);
    },()=>{
      if(isLive())wc.send(channel,'touch',null);
    });
  }
  function resize(r,mode){
    const {win,display}=r;
    const b=display.bounds;
    let width=Math.min(432,b.width),height=Math.min(694,b.height);
    if(mode==='bar'){width=Math.min(320,b.width);height=62}
    if(mode==='done'){width=Math.min(422,b.width);height=Math.min(242,b.height)}
    const x=b.x+(mode==='bar'?Math.max(0,b.width-width-20):Math.round((b.width-width)/2));
    const y=b.y+(mode==='bar'?32:Math.round((b.height-height)/2));
    win.setBounds(mode==='area'?b:{x,y,width,height});
  }
  async function closeFile(r,commit){
    if(r.final)return r.final;
    return r.final=(async()=>{
      await r.queue;
      if(!r.out)return false;
      await r.out.close();
      if(!commit||!r.bytes||r.failed){
        if(!r.bytes)await fs.unlink(r.temp).catch(()=>{});
        return false;
      }
      await fs.rename(r.temp,r.file);
      r.saved=true;
      return {name:path.basename(r.file),folder:path.dirname(r.file)};
    })();
  }
  function stop(r){
    if(!valid(r))return;
    if(!r.recording){r.win.destroy();return}
    clearLive(r);release(r);
    r.win.webContents.send(channel,'stop');
    if(!r.timeout)r.timeout=setTimeout(()=>{if(valid(r))r.win.destroy()},10000);
  }
  const moveDisplay=(_,display)=>{
    const r=current;
    if(r&&display.id===r.display.id)stop(r);
  };
  async function open(){
    if(current){
      if(!valid(current))return false;
      current.win.show();current.win.focus();return true;
    }
    const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const profile=session.fromPartition('galaxy-capture');
    const win=new BrowserWindow({
      frame:false,show:false,transparent:true,hasShadow:false,resizable:false,fullscreenable:false,
      minimizable:false,maximizable:false,skipTaskbar:true,alwaysOnTop:true,backgroundColor:'#00000000',
      title:'Запись экрана',webPreferences:{session:profile,backgroundThrottling:false,
        preload:path.join(__dirname,'record-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    });
    const r=current={win,display,queue:Promise.resolve(),bytes:0};
    const wc=win.webContents;
    const local=()=>valid(r)&&!wc.isDestroyed()&&wc.getURL()===location;
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    wc.on('will-navigate',event=>event.preventDefault());
    wc.once('render-process-gone',()=>{if(valid(r))win.destroy()});
    profile.setPermissionRequestHandler((owner,permission,reply,details)=>{
      reply(!!(owner===wc&&local()&&win.isFocused()&&r.armed&&
        (permission==='display-capture'||permission==='media'&&r.audio==='mic'&&
          details.mediaTypes?.length===1&&details.mediaTypes[0]==='audio')));
    });
    profile.setDisplayMediaRequestHandler(async(request,reply)=>{
      let grant={};
      if(local()&&win.isFocused()&&request.frame===wc.mainFrame&&request.userGesture&&
         request.videoRequested&&r.armed&&!r.granted&&request.audioRequested===(r.audio!=='none')){
        r.granted=true;
        try{
          const target=await source(display);
          if(target&&local()&&r.armed&&win.isFocused()){
            grant={video:target};
            if(request.audioRequested)grant.audio='loopback';
          }
        }catch{}
      }
      reply(grant);
    });
    win.setAlwaysOnTop(true,'screen-saver');
    win.setContentProtection(true);
    resize(r,'setup');
    win.on('close',e=>{if(r.recording){e.preventDefault();stop(r)}});
    const suspend=()=>{if(r.recording)stop(r);else if(valid(r))win.destroy()};
    const power=require('electron').powerMonitor;
    power.on('lock-screen',suspend);power.on('suspend',suspend);
    screen.on('display-removed',moveDisplay);screen.on('display-metrics-changed',moveDisplay);
    win.once('closed',()=>{
      clearLive(r);release(r);
      clearTimeout(r.timeout);
      power.off('lock-screen',suspend);power.off('suspend',suspend);
      screen.off('display-removed',moveDisplay);screen.off('display-metrics-changed',moveDisplay);
      if(current===r){
        current=null;
        profile.setDisplayMediaRequestHandler(null);profile.setPermissionRequestHandler(null);
      }
      closeFile(r,false).catch(()=>{});
    });
    try{
      await win.loadFile(page);
      if(!valid(r))return false;
      win.show();win.focus();return true;
    }catch{if(valid(r))win.destroy();return false}
  }
  ipcMain.handle(channel,async(e,op,value)=>{
    const r=current;
    if(!r||!valid(r)||e.sender!==r.win.webContents||e.senderFrame!==e.sender.mainFrame||e.sender.getURL()!==location)return false;
    const {win,display}=r;
    if(op==='info'){
      r.options??=await options.read();
      return {...r.options,light:light(),display:display.label||'Экран',width:display.bounds.width,height:display.bounds.height};
    }
    if(op==='failed'&&!r.recording){r.armed=false;resize(r,'done');return true}
    if(op==='close'){stop(r);return true}
    if(op==='show'&&r.saved){shell.showItemInFolder(r.file);return true}
    if(op==='cancel'&&!r.recording){r.armed=false;win.destroy();return true}
    if(op==='touches'&&r.recording&&r.touchBox&&!r.final&&!r.timeout){
      r.captureTaps=value===true;
      if(r.captureTaps)track(r);else release(r);
      return true;
    }
    if(op==='state'&&r.recording&&!r.final&&!r.timeout&&!r.ending){
      if(value===null){r.ending=true;clearLive(r);return true}
      if(typeof value?.paused!=='boolean'||!Number.isFinite(value.elapsed)||value.elapsed<0||
        value.revision!==(r.live?.revision||0)+1||value.paused===(r.live?.paused??true))return false;
      r.live={paused:value.paused,revision:value.revision,token:randomUUID(),elapsed:value.elapsed,since:performance.now()};
      changed(status());return true;
    }
    if(op==='finish'&&r.recording){
      clearLive(r);release(r);
      r.armed=false;
      const done=await closeFile(r,true).catch(()=>false);
      r.recording=false;
      if(valid(r)){
        if(r.timeout){win.destroy();return done}
        resize(r,'done');win.show();
      }
      return done;
    }
    if(op==='draw'&&r.recording&&!r.final&&!r.timeout){
      const b=display.bounds;
      if(value===true&&!r.drawing){
        const prev=win.getBounds();
        r.drawing=true;release(r);
        resize(r,'area');
        return {left:prev.x-b.x,top:prev.y-b.y,width:b.width,height:b.height};
      }
      if(r.drawing&&Number.isFinite(value?.left)&&Number.isFinite(value?.top)){
        const width=Math.min(320,b.width),height=62;
        r.drawing=false;
        win.setBounds({x:b.x+Math.max(0,Math.min(Math.round(value.left),b.width-width)),
          y:b.y+Math.max(0,Math.min(Math.round(value.top),b.height-height)),width,height});
        track(r);
        return true;
      }
      return false;
    }
    if(op==='chunk'&&r.recording&&!r.final&&!r.failed){
      if(!(value instanceof Uint8Array)||value.length>8*1024*1024||!value.length)return false;
      const next=r.queue.then(async()=>{
        if(r.failed)return false;
        await r.out.writeFile(value);
        r.bytes+=value.length;
        return true;
      }).catch(()=>{r.failed=true;return false});
      r.queue=next;
      return next;
    }
    if(r.recording||r.final||!win.isVisible())return false;
    if(op==='begin'&&r.armed&&r.granted&&!r.starting&&['webm','mp4'].includes(value)){
      r.armed=false;r.starting=true;
      try{
        const dest=r.options.folder;
        // Never re-create a vanished directory chosen by the user.
        if(r.options.custom){
          if(!(await fs.stat(dest)).isDirectory())return false;
        }else await fs.mkdir(dest,{recursive:true});
        const stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-');
        r.file=path.join(dest,'Screen-'+stamp+'-'+randomUUID().slice(0,8)+'.'+value);
        r.temp=r.file+'.part';
        r.out=await fs.open(r.temp,'wx');
        if(!valid(r)){await r.out.close();await fs.unlink(r.temp);return false}
        r.recording=true;
        resize(r,'bar');return true;
      }catch{return false}
    }
    if(!win.isFocused()||r.armed||r.starting||r.granted||r.editing||!r.options)return false;
    if(op==='quality'||op==='folder'){
      r.editing=true;
      try{
        const changed=await options.change(op,value);
        if(!changed||!valid(r))return false;
        return r.options=changed;
      }catch{return false}
      finally{r.editing=false}
    }
    if(op==='area'||op==='setup'){resize(r,op);return true}
    if(op==='arm'&&['none','media','mic'].includes(value?.audio)){
      if(value.showTaps===true){
        r.touchBox=touches.region(screen,display,value.rect);
        if(!r.touchBox)return false;
      }
      r.audio=value.audio;r.armed=true;return true;
    }
    return false;
  });
  app.on('before-quit',e=>{
    const r=current;
    if(!r?.recording)return;
    e.preventDefault();
    if(!r.quitting){
      r.quitting=true;r.win.once('closed',()=>setImmediate(()=>app.quit()));stop(r);
    }
  });
  return {open,status,command};
};
