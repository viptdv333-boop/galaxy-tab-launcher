// A dock folder keeps pointer capture while the Home renderer underneath
// handles cells, merging and paging. Only a successful save consumes a pin.
module.exports=function({home,bar,shade,favorites,notice,refresh}){
  let active,serial=0;
  function source(s){
    return !s.win.isDestroyed()&&shade.selected(s.win)===s.item;
  }
  function valid(s){
    if(!source(s)||!s.win.isFocused()||s.win.confirmingRemoval||
       s.dest!==home()||s.dest.isDestroyed()||!s.dest.isVisible()||
       s.panel!==bar()||s.panel.isDestroyed()||s.panel.displayId!==s.win.displayId)return false;
    const row=favorites.list().find(r=>r.appKey===s.folder);
    return row?.members?.includes(s.key)&&JSON.stringify(row.members)===s.snapshot&&!!favorites.tile(s.key);
  }
  function release(s){
    active=null;clearTimeout(s.timer);
    s.win.removeListener('blur',s.cancel);
    s.win.removeListener('closed',s.cancel);
  }
  function cancel(){
    const s=active;
    if(!s)return;
    release(s);
    if(!s.dest.isDestroyed())s.dest.webContents.send('dex',{homeDrop:{token:s.token,phase:'cancel'}});
  }
  function input(win,phase,folder,key,x,y){
    if(!win||win.isDestroyed())return;
    if(phase==='cancel'){if(win===active?.win)cancel();return;}
    if(phase==='start'){
      const item=shade.selected(win),dest=home(),panel=bar();
      if(!item?.browse||!item.fromHome||item.design||item.appKey!==folder||
         !item.members?.includes(key)||!dest||!panel||typeof key!=='string')return;
      const s={win,dest,panel,item,folder,key,token:'member-'+(++serial),snapshot:JSON.stringify(item.members)};
      if(!valid(s))return;
      cancel();active=s;
      s.cancel=()=>{if(active===s)cancel()};
      win.once('blur',s.cancel);win.once('closed',s.cancel);
    }
    const s=active;
    if(!s||win!==s.win||s.pending)return;
    if(key!==s.key||folder!==s.folder||!valid(s)||!Number.isFinite(x)||!Number.isFinite(y)||
      !['start','move','drop','pan-start','pan-move','pan-end','pan-cancel'].includes(phase))return cancel();
    const desk=s.dest.getContentBounds(),origin=win.getContentBounds(),barTop=s.panel.getContentBounds().y;
    s.pending=phase==='drop';
    clearTimeout(s.timer);
    s.timer=setTimeout(s.cancel,s.pending?3000:15000);
    s.dest.webContents.send('dex',{homeDrop:{key,folderFrom:folder,token:s.token,
      phase:phase==='start'?'move':phase,x:x+origin.x-desk.x,y:y+origin.y-desk.y,bottom:barTop-desk.y}});
  }
  function placed(sender,token,ok){
    const s=active;
    if(!s?.pending||s.token!==token||s.dest.isDestroyed()||sender!==s.dest.webContents)return;
    release(s);
    if(!ok)return;
    if(!valid(s)||!favorites.folderEdit('unpinMember',s.folder,s.key)){
      notice('Ярлык остался в папке избранного');return;
    }
    shade.hideFavorite(s.win);refresh();
  }
  return {input,placed,cancel};
};
