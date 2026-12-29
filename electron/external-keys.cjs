const {app,BrowserWindow,ipcMain,screen}=require('electron');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');

module.exports=function({layout,frontOfDock,dockSender,dockNotice,readTheme,readLayout}){
  let active,lastManual=0;
  function hide(s=active){
    if(!s||active!==s)return false;
    active=null;
    if(s.presented)s.panel.visibilityPolicy?.retain('typing',false);
    clearTimeout(s.timer);
    if(s.win&&!s.win.isDestroyed())s.win.destroy();
    if(s.proc&&!s.proc.killed&&s.proc.exitCode===null)s.proc.kill();
    return true;
  }
  function fail(s){
    if(hide(s))dockNotice('В этом окне ввод недоступен');
  }
  function build(s){
    if(active!==s)return;
    const {bounds}=s.display;
    s.width=bounds.width;
    s.height=layout(s.display).y-bounds.y;
    const w=s.win=new BrowserWindow({x:bounds.x,y:bounds.y,width:Math.min(s.width,550),height:210,
      frame:false,show:false,hasShadow:false,thickFrame:false,focusable:false,skipTaskbar:true,
      resizable:false,movable:false,minimizable:false,maximizable:false,fullscreenable:false,
      backgroundColor:'#26262b',title:'Экранная клавиатура',
      webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
    w.setAlwaysOnTop(true,'screen-saver');
    w.on('page-title-updated',event=>event.preventDefault());
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    w.webContents.on('will-navigate',e=>e.preventDefault());
    w.webContents.on('render-process-gone',()=>hide(s));
    w.on('closed',()=>hide(s));
    w.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'external-keys'}).catch(()=>fail(s));
  }
  async function toggle(panel,expected,x,y){
    // A dock tap can also be reported as a new touch in the focused window.
    // Never turn a pending automatic opening into a toggle or replay that tap.
    if(!expected){
      lastManual=Date.now();
      if(active?.automatic&&!active.win?.isVisible())return;
    }else if(Date.now()-lastManual<450)return;
    if(expected&&x==='dismiss'){
      if(active?.id===expected)hide();
      return;
    }
    if(expected&&active?.id===expected&&active?.win&&x!==undefined)return;
    if(hide()&&!expected)return;
    const s=active={panel,automatic:!!expected};
    s.timer=setTimeout(()=>fail(s),4800);
    const id=await frontOfDock(panel);
    if(active!==s)return;
    if(expected&&expected!==id)return hide(s);
    if(!/^\d+-\d+$/.test(id)||panel.isDestroyed())return fail(s);
    s.id=id;
    s.display=screen.getAllDisplays().find(d=>d.id===panel.displayId);
    if(!s.display)return fail(s);
    const proc=s.proc=spawn(path.join(__dirname,'../native/TouchKeys.exe'),id.split('-'),{windowsHide:true,stdio:['pipe','pipe','ignore']});
    proc.once('error',()=>fail(s));
    proc.stdin.on('error',()=>hide(s));
    proc.once('exit',code=>{if(code===3||!s.win)fail(s);else hide(s)});
    createInterface({input:proc.stdout}).once('line',line=>{
      const match=/^ready(?: (-?\d+) (-?\d+))?$/.exec(line);
      if(!match)return fail(s);
      try{build(s)}catch{fail(s)}
    });
  }
  ipcMain.handle('android-shell:external-keys',(event,op,value)=>{
    if(event.senderFrame!==event.sender.mainFrame)return false;
    if(op==='toggle'){
      const panel=dockSender(event);
      if(!panel?.isVisible())return false;
      return toggle(panel).catch(()=>hide());
    }
    const s=active;
    if(!s?.win||s.win.isDestroyed()||event.sender!==s.win.webContents)return false;
    if(op==='close')return hide();
    if(op==='clipboard-history')return require('./clipboard-history.cjs')(value?.action,value?.id);
    if(op==='spelling')return require('./spelling.cjs')(value?.word,value?.lang);
    if(op==='init')return {width:s.width,height:s.height,prefs:readLayout(),theme:readTheme()};
    if(op==='bounds'){
      if(!Array.isArray(value)||value.length!==4||!value.every(Number.isFinite))return false;
      const [x,y,width,height]=value.map(Math.round);
      if(width<220||width>s.width||height<120||height>Math.min(s.height,435)||x<0||y<0||x+width>s.width||y+height>s.height)return false;
      s.win.setBounds({x:s.display.bounds.x+x,y:s.display.bounds.y+y,width,height});
      if(!s.win.isVisible()){
        s.win.showInactive();clearTimeout(s.timer);
        s.presented=true;
        s.panel.visibilityPolicy?.retain('typing',true);
      }
      return true;
    }
    if(op!=='key'||typeof value!=='string'||!/^(?:back|all|copy|cut|paste|undo|redo|enter|shift-enter|(?:select-)?(?:left|right|up|down|home|end)|[^\p{C}\p{Zl}\p{Zp}])$/u.test(value))return false;
    if(!s.proc.stdin.writable||!s.proc.stdin.write(value+'\n'))return hide();
    return true;
  });
  app.on('before-quit',()=>hide());
  return {hide:()=>hide(),auto:(panel,id,x,y)=>toggle(panel,id,x,y).catch(()=>hide())};
};
