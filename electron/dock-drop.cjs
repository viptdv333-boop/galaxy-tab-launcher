const {zoneAt}=require('../src/dropZone.mjs');
function controller({bounds,lookup,front,preview,open,notice,partner,release,dismiss}){
  let drag;
  function hold(win,key){
    if(!drag||drag.win!==win||drag.key!==key||drag.visible||win.onDesktop||!lookup(key))return false;
    drag.holding=true;
    return true;
  }
  function cancel(win){
    if(!drag||win&&drag.win!==win)return;
    const d=drag;drag=null;clearTimeout(d.timer);
    if(d.holding)dismiss?.(d.win.displayId,d.key);
    if(d.visible)preview(d.win.displayId,null);
  }
  function input(win,phase,key,x,y){
    if(!win)return;
    if(phase==='cancel')return cancel(win);
    if(phase==='start'){
      cancel();
      const item=lookup(key),area=bounds(win);
      if(!area||!item||win.onDesktop)return;
      const started=drag={win,key,item,...area,first:front(win)};
      if(partner)started.peer=Promise.resolve(started.first).then(partner).then(peer=>{
        if(peer&&drag===started){
          started.axis=peer.axis;
          if(started.visible)preview(win.displayId,{...started.last,splitAxis:peer.axis});
        }
        return peer;
      }).catch(()=>null);
    }
    const d=drag;
    if(!d||d.win!==win||key!==d.key)return;
    clearTimeout(d.timer);
    if(phase==='release'){
      if(d.holding&&!d.visible&&!win.onDesktop&&lookup(key)){
        d.holding=false;release?.(win.displayId,key);
      }
      return cancel(win);
    }
    if(win.onDesktop||!Number.isFinite(x)||!Number.isFinite(y))return cancel();
    d.timer=setTimeout(()=>cancel(win),15000);
    if(phase==='start')return;
    const zone=zoneAt(x,d.height+y,d.width,d.height);
    if(phase==='move'){
      if(d.holding){d.holding=false;dismiss?.(win.displayId,key);}
      const info={zone,x,y:y+d.height,splitAxis:d.axis};
      d.last=info;
      if(!d.visible)info.item=d.item;
      if(!preview(win.displayId,info))return cancel();
      d.visible=true;return;
    }
    if(phase!=='drop'||!d.visible||zone==='cancel'||!lookup(key))return cancel();
    preview(win.displayId,null);d.visible=false;
    return Promise.all([d.first,d.peer]).then(async ([first,peer])=>{
      if(d!==drag)return;
      cancel();
      if(!first||win.isDestroyed()||win.onDesktop||!lookup(key)){
        notice('Сначала откройте приложение с изменяемым размером окна');return;
      }
      if(!await open(first,key,{zone,win,partner:peer}))notice('Не удалось разместить окно. Выберите другое приложение');
    }).catch(()=>notice('Не удалось разместить окно'));
  }
  return {input,cancel,hold};
}
async function place(first,second,{zone,partner},{guardRequests,native,recent,link}){
  if(!['left','right','top','bottom','popup'].includes(zone))return false;
  if(![first,second].every(id=>/^\d+-\d+$/.test(id)))return false;
  const third=zone!=='popup'&&partner;
  if(third&&(!/^\d+-\d+$/.test(partner.id)||[first,second].includes(partner.id)))return false;
  const command=third?['layout','third',first,partner.id,second,zone]:['layout','drop',first,second,zone];
  if(!await guardRequests.read(command.join(':'),()=>false))return false;
  if(zone!=='popup')link?.(third?[first,partner.id,second]:[first,second]);
  const ok=zone==='popup'?await native('focus',second):await native('group',third?[second,first,partner.id]:[second,first]);
  if(ok)recent.visit(second);
  return ok;
}
module.exports={controller,zoneAt,place};
