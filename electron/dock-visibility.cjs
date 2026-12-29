// Keep the full home dock. Only auto-hide after the native touch strip
// and the launcher's home surface have passed startup checks.
module.exports=function visibility(win,{delay=3000,schedule=setTimeout,cancel=clearTimeout,log=()=>{}}={}){
  let pinned=true,timer=null,held=false;
  // A keyboard and a folder can overlap. Only the last one to close
  // starts a fresh timeout. An explicit downward swipe is still honoured.
  const owners=new Set();
  function retain(source,active){
    if(win.isDestroyed()||owners.has(source)===active)return;
    if(active){
      owners.add(source);
      if(!win.isVisible())reveal();else clear();
    }else{
      owners.delete(source);
      if(!owners.size)expire();
    }
  }
  function clear(){cancel(timer);timer=null}
  function expire(){
    clear();
    if(pinned||owners.size||win.isDestroyed()||!win.isVisible())return;
    timer=schedule(()=>{
      timer=null;
      if(!pinned&&!owners.size&&!win.isDestroyed()&&win.isVisible()){
        held=false;
        win.hide();
        if(win.isVisible())log('remained visible');
      }
    },held?60000:delay);
  }
  function reveal(){
    if(win.isDestroyed())return;
    if(win.isMinimized())win.restore();
    if(!win.isVisible())win.showInactive();
    if(!win.isAlwaysOnTop())win.setAlwaysOnTop(true,'screen-saver');
    win.moveTop();
    expire();
  }
  function sync(required,hideOnEntry=false){
    const changed=required!==pinned;
    if(changed)log((required?'home':'overlay')+' visible='+win.isVisible());
    pinned=required;
    if(pinned){held=false;reveal()}
    else if(hideOnEntry){
      // A touch on Home may end after the foreground has changed.
      // Do not let that stale contact keep navigation over the app.
      held=false;
      if(!owners.size)dismiss();else expire();
    }
    else if(changed||!timer&&win.isVisible())expire();
  }
  function contact(down){
    if(pinned||win.isDestroyed()||!win.isVisible())return;
    held=down;expire();
  }
  function configure(seconds){
    if(delay!==seconds*1000){
      delay=seconds*1000;
      expire();
    }
  }
  function dismiss(){
    if(pinned||win.isDestroyed()||!win.isVisible())return;
    clear();held=false;win.hide();
  }
  return {sync,reveal,retain,contact,dismiss,configure,dispose:clear};
};
