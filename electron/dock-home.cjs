// The dock and the home grid live in separate windows. The dock keeps
// capture, and the grid owns placement, including page changes during a drag.
module.exports=function({home,bar,favorites,shade,refresh,notice}){
  let active,serial=0;
  const snapshot=key=>{
    const row=favorites.list().find(a=>a.appKey===key);
    return row&&!row.missing&&JSON.stringify([key,row.members,row.name,row.color]);
  };
  function cancel(win){
    if(!active||win&&active.win!==win)return;
    const d=active;active=null;clearTimeout(d.timer);
    if(d.holding)shade.dismissMenu(d.win.displayId,d.key);
    if(d.visible&&!d.dest.isDestroyed())d.dest.webContents.send('dex',{homeDrop:{phase:'cancel',token:d.token}});
  }
  function current(d){
    return d.win===bar()&&!d.win.isDestroyed()&&d.dest===home()&&!d.dest.isDestroyed()&&
      d.dest.isVisible()&&d.dest.isFocused()&&snapshot(d.key)===d.row;
  }
  function input(win,phase,key,x,y){
    if(!win||win!==bar())return;
    if(phase==='cancel')return cancel(win);
    if(phase==='start'){
      cancel();
      const dest=home(),row=typeof key==='string'&&snapshot(key);
      if(!row||!dest||dest.isDestroyed()||!dest.isFocused())return;
      active={win,dest,key,row,token:++serial};
    }
    const d=active;
    if(!d||win!==d.win||key!==d.key||d.pending)return;
    if(phase==='release'){
      if(d.holding&&!d.visible&&current(d)){
        d.holding=false;shade.releaseFavorite(win.displayId,key);
      }
      return cancel(win);
    }
    if(!Number.isFinite(x)||!Number.isFinite(y))return cancel(win);
    clearTimeout(d.timer);
    d.timer=setTimeout(()=>cancel(win),phase==='drop'?3000:15000);
    if(phase==='start')return;
    if(phase!=='move'&&phase!=='drop')return cancel(win);
    if(!d.visible){d.holding=false;shade.dismissMenu(win.displayId,key);}
    if(!current(d))return cancel(win);
    const dock=win.getContentBounds(),desk=d.dest.getContentBounds();
    d.visible=true;d.pending=phase==='drop';
    d.dest.webContents.send('dex',{homeDrop:{key,token:d.token,phase,
      x:x+dock.x-desk.x,y:y+dock.y-desk.y,bottom:dock.y-desk.y}});
  }
  function placed(sender,token,ok){
    const d=active;
    if(!d||!d.pending||sender!==d.dest.webContents||token!==d.token)return;
    clearTimeout(d.timer);active=null;
    if(!ok)return;
    // Remove exactly one pin, only after the layout was saved. A stale
    // acknowledgement must never remove a new folder or another favorite.
    if(!current(d)||!favorites.unpin(d.key)){notice('Ярлык остался в избранном');return;}
    refresh();
  }
  function hold(win,key){
    if(!active||active.win!==win||active.key!==key||active.visible||!current(active))return false;
    active.holding=true;
    return true;
  }
  return {input,placed,cancel,hold};
};
