// The favorites menu owns capture. Forward only a verified action to the
// desktop beneath it, using logical display coordinates on both windows.
module.exports=function({home,bar,shade,favorites}){
  let active,serial=0;
  function end(phase='cancel',point={}){
    const s=active;
    if(!s)return;
    active=null;clearTimeout(s.timeout);
    s.win.removeListener('blur',s.lost);
    s.win.removeListener('closed',s.lost);
    if(!s.dest.isDestroyed())s.dest.webContents.send('dex',{homeDrop:{...s.payload,...point,phase}});
    if(!s.win.isDestroyed()&&shade.selected(s.win)===s.item)shade.hideFavorite(s.win);
  }
  function input(win,phase,owner,action,x,y){
    if(!win||win.isDestroyed())return;
    if(phase==='cancel'){if(active?.win===win)end();return}
    const item=shade.selected(win),dest=home(),panel=bar();
    if(!item?.fromHome||item.browse||!panel||panel.isDestroyed()||panel.displayId!==win.displayId||
       !win.isFocused()||!dest||dest.isDestroyed()||!dest.isVisible()||win.confirmingRemoval||
       !favorites.has(item.appKey)||(item.baseKey||item.appKey)!==owner||!item.actions?.includes(action)||
       !Number.isFinite(x)||!Number.isFinite(y)){
      if(active?.win===win)end();
      return;
    }
    const key='action:'+owner+':'+action;
    if(phase==='start'){
      if(active||!favorites.tile(key)?.command)return;
      const desk=dest.getContentBounds(),origin=win.getContentBounds(),bottom=panel.getContentBounds().y-desk.y;
      const payload={token:'command-'+(++serial),key,commandFrom:item.appKey,bottom};
      const lost=()=>end();
      active={win,item,dest,payload,lost,left:origin.x-desk.x,top:origin.y-desk.y,x,y};
      win.once('blur',lost);win.once('closed',lost);
    }
    const s=active;
    if(!s||s.win!==win)return;
    if(item!==s.item||s.payload.key!==key||dest!==s.dest||!favorites.tile(key)?.command)return end();
    const point={x:x+s.left,y:y+s.top};
    if(Math.hypot(s.x-x,s.y-y)>12)s.moved=true;
    if(phase==='drop')return end(s.moved?'drop':'cancel',point);
    if(phase!=='start'&&phase!=='move')return end();
    clearTimeout(s.timeout);s.timeout=setTimeout(s.lost,15000);
    dest.webContents.send('dex',{homeDrop:{...s.payload,...point,phase:'move'}});
  }
  return {input};
};
