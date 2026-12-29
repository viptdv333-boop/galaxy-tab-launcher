const {BrowserWindow,ipcMain,screen}=require('electron');
const path=require('node:path');
const shades=new Map();
let nativeReady=false,returnToApp;
function onReturn(fn){returnToApp=fn;}
const file=path.join(__dirname,'../dist/index.html');

function position(win,display){
  const {x,y,width,height}=display.bounds;
  if(win.opened&&(win.kind==='edge'||win.kind==='favorite'&&win.item?.browse)){
    win.setBounds({x,y,width,height:height-win.dockHeight});win.setShape([]);return;
  }
  if(win.opened&&win.kind==='favorite'){
    const count=win.item.choices?.length||0;
    const w=Math.min(count?352:274,width-16);
    const h=Math.min(height-win.dockHeight-8,68+52*(1+(win.item.actions?.length||0)+Number(!count&&!!win.item.running)+Number(!count&&!!win.item.selectedWindow?.instance)+Number(!!win.item.removable)+Number(!!win.item.canSplit)+Number(!!win.item.members))+Math.min(4,count)*58);
    const left=Math.max(8,Math.min(width-w-8,Math.round(win.anchor-w/2)));
    win.tip=Math.max(22,Math.min(w-22,win.anchor-left));
    win.setBounds({x:x+left,y:y+height-win.dockHeight-h,width:w,height:h});
    win.setShape([]);return;
  }
  const margin=12;
  const panelWidth=Math.min(width-24,Math.max(398,Math.min(520,Math.round(width*.31))));
  const h=Math.min(780,height-win.dockHeight-2*margin);
  const left=win.kind==='notifications';
  const bounds=win.opened?
    {x:left?x+margin:x+width-panelWidth-margin,y:y+margin,width:panelWidth,height:h}:
    {x,y,width,height:72};
  win.setBounds(bounds);
  // Cover both halves of the top edge without covering the glyphs
  // of the underlying minimise, maximise and close buttons.
  win.setShape(win.opened?[]:require('./pixel-shape.cjs')([
    {x:0,y:0,width,height:12},
    {x:0,y:12,width:8,height:44},
    {x:width-8,y:12,width:8,height:44}
  ],display.scaleFactor));
}
function toggle(win,open,kind="quick",item=null,anchor=0){
  if(!win||win.isDestroyed()||(win.opened===open&&(!open||(win.kind===kind&&!item))))return;
  const display=screen.getAllDisplays().find(d=>d.id===win.displayId);
  if(!display)return;
  if(win.dropPreview)preview(win.displayId,null);
  const restore=!open&&win.kind==='edge'?win.restoreFocus:null;
  win.restoreFocus=null;
  if(!open||!win.opened)win.caller=null;
  win.noticeDrag=null;
  win.kind=kind;
  win.item=item;win.anchor=anchor;
  win.opened=open;
  win.dockPolicy?.retain('favorite',open&&kind==='favorite');
  // A touch-only panel must not become the foreground window. In particular,
  // Windows can leave an invisible layered window in front after a touch dismissal.
  const passive=open&&(kind==='edge'||kind==='favorite'&&item?.holding);
  // Hide first so Windows hands foreground back to the caller before the
  // flyout becomes non-activating. Blurring first can promote the desktop.
  if(!open)win.hide();
  win.setFocusable(open&&!passive);
  position(win,display);
  win.webContents.send('dex',{shade:open,kind,item,tip:win.tip});
  if(restore)restore();
  if(passive){win.showInactive();}
  else if(open){win.show();win.focus();}
  else if(win.enabled&&!nativeReady)win.showInactive();
}
function add(opts,display,dockHeight,dockPolicy){
  const win=new BrowserWindow({...opts,width:160,height:72,skipTaskbar:true,movable:false,focusable:false,
    minimizable:false,maximizable:false,fullscreenable:false,thickFrame:false,resizable:false,
    hasShadow:false,transparent:true,backgroundColor:'#00000000'});
  win.displayId=display.id;
  win.dockHeight=dockHeight;
  win.dockPolicy=dockPolicy;
  win.opened=false;
  shades.set(display.id,win);
  win.setAlwaysOnTop(true,'screen-saver');
  win.setMenu(null);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.on('blur',()=>{if(!win.confirmingTun&&!win.confirmingPower&&!win.confirmingRemoval&&!win.startingControlCenter)toggle(win,false);});
  win.on('closed',()=>{
    dockPolicy?.retain('favorite',false);
    if(shades.get(display.id)===win)shades.delete(display.id);
  });
  win.webContents.on('render-process-gone',()=>{if(!win.isDestroyed()&&win.opened)toggle(win,false)});
  win.loadFile(file,{hash:'shade'}).then(()=>{
    if(win.isDestroyed())return;
    position(win,display);win.ready=true;
    if(win.enabled&&!nativeReady)win.showInactive();
  });
}
function showHandle(displayId,enabled){
  const win=shades.get(displayId);
  if(!win||win.isDestroyed())return;
  win.enabled=enabled;
  if(!win.ready||win.opened||win.dropPreview)return;
  if(enabled&&!nativeReady){if(!win.isVisible())win.showInactive();win.moveTop();}
  else if(win.isVisible())win.hide();
}
// Use the existing transparent window without taking focus or touch capture.
function preview(displayId,data){
  const win=shades.get(displayId);
  const display=screen.getAllDisplays().find(d=>d.id===displayId);
  if(!win?.ready||win.isDestroyed()||!display||win.confirmingPower||win.confirmingRemoval)return false;
  if(!data){
    if(win.dropPreview){
      win.dropPreview=false;win.hide();win.setIgnoreMouseEvents(false);
      win.webContents.send('dex',{dropPreview:null});
      position(win,display);showHandle(displayId,win.enabled);
    }
    return true;
  }
  if(selected(win))toggle(win,false);
  if(win.opened)return false;
  const first=!win.dropPreview;
  if(first){
    win.dropPreview=true;
    win.setFocusable(false);win.setIgnoreMouseEvents(true);
    win.setBounds({...display.bounds,height:display.bounds.height-win.dockHeight});
    win.setShape([]);
  }
  win.webContents.send('dex',{dropPreview:data});
  if(first)win.showInactive();
  return true;
}
// Keep the same native window and pointer capture throughout a notification drag.
function beginNotice(win,token){
  if(!win?.opened||shades.get(win.displayId)!==win||!['notifications','quick','expanded'].includes(win.kind)||
    !win.caller||win.noticeDrag||!win.isFocused())return null;
  const d=screen.getAllDisplays().find(d=>d.id===win.displayId);
  if(!d)return null;
  const area={...d.bounds,height:d.bounds.height-win.dockHeight};
  win.noticeDrag={token,area,caller:win.caller};
  win.setBounds(area);win.setShape([]);
  return area;
}
function endNotice(win,token){
  if(!win||win.isDestroyed()||!win.noticeDrag||win.noticeDrag.token!==token)return;
  win.noticeDrag=null;
  const display=screen.getAllDisplays().find(d=>d.id===win.displayId);
  if(display)position(win,display);
}
async function finishNotice(win,drag){
  if(!drag||win.isDestroyed()||win.noticeDrag!==drag||win.caller!==drag.caller||!win.isFocused())return false;
  win.noticeDrag=null;
  const first=drag.caller.id;
  // Win32 may pick a different previous window when the focused shade hides.
  // Hand off while this exact shade is still foreground. The pair controller
  // independently checks the foreground and original PID before placement.
  if(returnToApp)await returnToApp(String(win.getNativeWindowHandle().readBigUInt64LE()),first);
  if(!win.isDestroyed()&&win.caller===drag.caller)toggle(win,false);
  return first;
}
function resize(display,height){
  const win=shades.get(display.id);
  if(win&&!win.isDestroyed()){
    if(win.noticeDrag)toggle(win,false);
    win.dockHeight=height;preview(display.id,null);position(win,display);}
}
// Return before hiding a focused touch menu. The native helper checks both
// windows and refuses the handoff if the user already switched apps.
function returnAndDismiss(w){
  if(!w.opened||!w.caller||!returnToApp){toggle(w,false);return;}
  const caller=w.caller;
  if(caller.pending)return caller.pending;
  caller.pending=Promise.resolve(returnToApp(String(w.getNativeWindowHandle().readBigUInt64LE()),caller.id))
    .catch(()=>false).finally(()=>{if(!w.isDestroyed()&&w.caller===caller)toggle(w,false)});
  return caller.pending;
}
function dismiss(back=false){
  const win=[...shades.values()].find(w=>w.opened);
  if(win&&back&&['quick','expanded','notifications','edge','favorite'].includes(win.kind))win.webContents.send('dex',{shadeBack:true});
  else if(win&&back)returnAndDismiss(win);
  else if(win)toggle(win,false);
  return !!win;
}
ipcMain.handle('android-shell:shade',(event,open)=>{
  const w=BrowserWindow.fromWebContents(event.sender);
  if(!w||shades.get(w.displayId)!==w)return;
  if(!open)return returnAndDismiss(w);
  toggle(w,!!open,open==="notifications"?"notifications":open==="expanded"?"expanded":"quick");
});
function edge([action,x,y,origin]){
  if(action==='ready'||action==='failed'){
    nativeReady=action==='ready';
    for(const w of shades.values())showHandle(w.displayId,w.enabled);
  }else if(action==='quick'||action==='expanded'||action==='notifications'){
    const display=screen.getDisplayNearestPoint(screen.screenToDipPoint({x:Number(x)+5,y:Number(y)+5}));
    const win=shades.get(display.id);
    toggle(win,true,action);
    if(win?.opened&&/^\d+-\d+$/.test(origin))win.caller={id:origin};
  }
}
function favorite(displayId,item,x,caller){
  const win=shades.get(displayId);
  if(!win?.ready||win.confirmingPower||win.confirmingRemoval)return;
  const previous=win.kind==='favorite'&&win.opened&&win.item?.appKey===item.appKey?win.caller:null;
  toggle(win,true,'favorite',item,x);
  if(selected(win)===item)win.caller=caller&&/^\d+-\d+$/.test(caller)?{id:caller}:previous;
}
function selected(win){
  return win&&shades.get(win.displayId)===win&&win.opened&&win.kind==='favorite'?win.item:null;
}
function hideFavorite(win,restore=false){
  if(!selected(win))return;
  if(restore)return returnAndDismiss(win);
  toggle(win,false);
}
function dismissMenu(displayId,key){
  const win=shades.get(displayId);
  const item=selected(win);
  if(item?.appKey===key&&!win.confirmingRemoval)hideFavorite(win,!item.holding);
}
function releaseFavorite(displayId,key){
  const win=shades.get(displayId),item=selected(win);
  if(!item?.holding||item.appKey!==key)return;
  item.holding=false;
  win.setFocusable(true);win.focus();
}
function refreshFavorite(displayId,item,running,fresh){
  const win=shades.get(displayId);
  if(selected(win)===item)favorite(displayId,fresh||{...item,running},win.anchor);
}
function showEdge(id,item,restore){
  const win=shades.get(id);
  if(!win?.ready||win.isDestroyed()||win.opened||win.dropPreview)return false;
  toggle(win,true,'edge',item);
  // Search or accessibility may activate this otherwise passive panel.
  // Return before hiding it, with the foreground and both PIDs checked natively.
  if(/^\d+-\d+$/.test(item.first))win.caller={id:item.first};
  win.restoreFocus=restore;return true;
}
function foregroundChanged(){
  for(const win of shades.values())if(win.opened&&win.kind==='edge'&&!win.isFocused())toggle(win,false);
}
module.exports={releaseFavorite,beginNotice,endNotice,finishNotice,dismissMenu,onReturn,foregroundChanged,closeEdge:win=>{if(shades.get(win.displayId)===win&&win.kind==='edge')toggle(win,false)},showEdge,preview,favorite,refreshFavorite,selected,hideFavorite,open:(id,kind='quick',caller)=>{
    const win=shades.get(id);
    toggle(win,true,kind);
    if(win?.opened&&caller&&/^\d+-\d+$/.test(caller))win.caller={id:caller};
  },openAccessEditor:id=>{
    const win=shades.get(id);
    if(!win?.ready||win.isDestroyed()||win.opened)return false;
    toggle(win,true,'expanded',{accessEditor:true});
    return win.opened;
  },edge,add,showHandle,resize,dismiss,remove:id=>shades.get(id)?.destroy(),
  ownsOpen:win=>shades.get(win.displayId)===win&&win.opened};
