const {zoneAt}=require('../src/dropZone.mjs');
module.exports=function noticeDrop({home,panelFor,known,shade,partner,place,activate,front,list,key,arrange,pick,sleep,report}){
  let pending,revision=0;
  const fail=()=>({status:'error'});
  const cancel=(win,token)=>{
    if(win===home()){
      if(pending?.token===token)pending=null;
    }else shade.endNotice(win,token);
  };
  async function fromHome(panel,app,zone,ticket){
    if(!await activate(app))return false;
    for(let n=0;n<28;n++){
      await sleep(n<6?110:230);
      if(ticket!==revision||panel.isDestroyed())return false;
      const id=await front(panel);
      if(!id)continue;
      const rows=await list();
      const row=rows?.find(w=>w.id===id);
      if(row&&key(row)===app&&ticket===revision&&id===await front(panel)){
        if(zone==='popup')return arrange(id);
        pick({splitFrom:id,splitSide:zone});return true;
      }
      if(row)return false;
    }
    return false;
  }
  async function input(win,app,{action,token,x,y}){
    const desktop=win===home(),panel=panelFor(desktop?null:win.displayId);
    if(!panel||panel.isDestroyed()||!known(app))return fail();
    if(action==='lift'){
      if(!win.isFocused())return fail();
      const area=desktop?win.getContentBounds():shade.beginNotice(win,token);
      if(!area)return fail();
      if(desktop){
        const dock=panel.getContentBounds();
        if(dock.y>area.y&&dock.y<area.y+area.height)area.height=dock.y-area.y;
      }
      const drag=desktop?(pending={token,area}):win.noticeDrag;
      drag.app=app;
      if(!desktop)drag.partner=await partner(drag.caller.id);
      if(drag!==(desktop?pending:win.noticeDrag))return fail();
      return {status:'ok',area,splitAxis:drag.partner?.axis};
    }
    const drag=desktop?pending:win.noticeDrag;
    if(!drag||drag.token!==token||drag.app!==app||!win.isFocused())return fail();
    const zone=zoneAt(x,y,drag.area.width,drag.area.height);
    if(action!=='drop'||zone==='cancel')return fail();
    const ticket=++revision;
    if(desktop){
      pending=null;
      return {status:await fromHome(panel,app,zone,ticket)?'ok':'error',picker:zone!=='popup'};
    }
    const first=await shade.finishNotice(win,drag);
    if(!first)return fail();
    // Wait only for the captured foreground owner, never select a substitute.
    let owner;
    for(let n=0;n<6;n++){
      if(ticket!==revision||panel.isDestroyed())return fail();
      owner=await front(panel);
      if(owner)break;
      await sleep(32);
    }
    if(owner!==first||ticket!==revision){
      report('Активное окно изменилось. Повторите перенос');return fail();
    }
    if(!await place(first,app,{zone,partner:drag.partner,win:panel})){
      report('Не удалось разместить окно. Выберите другое приложение');
      return fail();
    }
    return {status:'ok'};
  }
  return {input,cancel};
};
