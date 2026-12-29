const path=require('node:path');
const {BrowserWindow,ipcMain,screen}=require('electron');

// The window remains inactive. Clip both painting and input to the symbols
// before the first show, including after a change in display metrics.
module.exports=function({layout,action}){
  let win,items=[],ready=false,revision=0;
  const bounds=()=>{
    const d=screen.getPrimaryDisplay();
    return {...d.bounds,height:d.bounds.height-layout(d).height};
  };
  const sync=()=>{
    if(!ready||!win||win.isDestroyed())return;
    win.webContents.send('smart-items',{revision:++revision,items});
  };
  function clear(){
    ready=false;const w=win;win=null;
    if(w&&!w.isDestroyed())w.destroy();
  }
  function resize(){
    if(!win||win.isDestroyed())return;
    win.hide();win.setBounds(bounds());sync();
  }
  function show(cards){
    items=cards;
    if(!items.length)return clear();
    if(win&&!win.isDestroyed())return sync();
    const w=win=new BrowserWindow({...bounds(),title:'DeX · Плавающие уведомления',
      show:false,frame:false,transparent:true,hasShadow:false,skipTaskbar:true,focusable:false,
      resizable:false,minimizable:false,maximizable:false,fullscreenable:false,
      webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,
        backgroundThrottling:false,preload:path.join(__dirname,'float-preload.cjs')}});
    w.setAlwaysOnTop(true,'floating');
    w.setMenu(null);
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    w.webContents.on('will-navigate',e=>e.preventDefault());
    w.on('closed',()=>{if(win===w){win=null;ready=false}});
    w.webContents.once('render-process-gone',()=>{if(win===w)clear()});
    w.loadFile(path.join(__dirname,'../dist/index.html'),{hash:'smart-notices'}).then(()=>{
      if(win===w&&!w.isDestroyed()){ready=true;sync()}
    }).catch(()=>{if(win===w)clear()});
  }
  const valid=e=>win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame===e.sender.mainFrame;
  ipcMain.on('smart-shape',(event,rev,boxes)=>{
    if(!valid(event)||rev!==revision||!Array.isArray(boxes)||!boxes.length||boxes.length>7)return;
    const {width,height}=win.getContentBounds();
    if(!boxes.every(r=>r&&[r.x,r.y,r.width,r.height].every(Number.isSafeInteger)&&
      r.width>0&&r.width<=84&&r.height>0&&r.height<=84&&r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height))return;
    win.setShape(require('./pixel-shape.cjs')(boxes,screen.getDisplayMatching(win.getBounds()).scaleFactor));
    if(!win.isVisible())win.showInactive();
  });
  ipcMain.handle('smart-action',(e,id,kind)=>{
    if(!valid(e)||!win.isVisible()||!items.some(item=>item.id===id))return false;
    return action(id,kind);
  });
  return {show,resize,clear};
};
