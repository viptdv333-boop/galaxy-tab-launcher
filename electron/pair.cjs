// The second pane can be an installed app. Never use an arbitrary new foreground
// window as the target: require the same catalog identity used for activation.
module.exports=function createPair({list,key,launch,another,canonical=id=>id,place,sleep,active,attempts=36}){
  let generation=0;
  const cancel=()=>{++generation};
  async function open(first,app,options,newWindow=false,startApp=null){
    const ticket=++generation;
    app=canonical(app);
    if(startApp!=null){
      if(!newWindow||first!=null||options?.window||options?.zone||!another)return false;
      startApp=canonical(startApp);
    }
    let started=false,initial,existing,candidate,starting=false;
    for(let i=0;i<attempts;i++){
      const windows=await list();
      if(ticket!==generation||!Array.isArray(windows)||windows.failed)return false;
      // A shortcut dragged from Home can still be unopened. Bind its new
      // window before asking for a blank second pane, even for two Files views.
      if(startApp!=null&&!first){
        const matches=windows.filter(w=>key(w)===startApp);
        if(!starting){
          if(matches.length||app!==startApp&&!windows.some(w=>key(w)===app))return false;
          if(!await active(null,null,false,options)||ticket!==generation||!await launch(startApp))return false;
          starting=true;
        }else if(matches.length>1)return false;
        else if(matches.length===1&&matches[0].id===candidate?.id&&matches[0].instance===candidate.instance){
          first=matches[0].id;candidate=null;
        }else candidate=matches[0];
        if(!first){
          if(ticket!==generation)return false;
          await sleep(i<6?145:275);continue;
        }
      }
      const primary=windows.find(w=>w.id===first);
      if(!primary||options?.originInstance&&options.originInstance!==primary.instance)return false;
      if(initial&&initial.instance!==primary.instance)return false;
      initial=primary;
      // Only an explicit "New window" may bypass existing browser siblings.
      // Snapshot every handle before launching. A new target must be unique and stable.
      if(newWindow){
        if(!another||options?.zone||options?.window)return false;
        if(!started){
          if(!windows.some(w=>key(w)===app))return false;
          if(!await active(first,null,starting,options)||ticket!==generation)return false;
          existing=new Set(windows.map(w=>w.id));
          if(!await another(app))return false;
          started=true;
        }else{
          const matches=windows.filter(w=>!existing.has(w.id)&&key(w)===app);
          if(matches.length>1)return false;
          const next=matches[0];
          if(next&&candidate?.id===next.id&&candidate.instance===next.instance){
            if(!await active(first,next.id,true,options)||ticket!==generation)return false;
            return place(first,next.id,true,options);
          }
          candidate=next&&{id:next.id,instance:next.instance};
        }
        if(ticket!==generation)return false;
        await sleep(i<6?145:275);
        continue;
      }
      const target=options?.window;
      if(target){
        const secondary=windows.find(w=>w.id===target.id&&w.instance===target.instance&&key(w)===app);
        if(!secondary||secondary===primary&&options.zone!=='popup')return false;
        if(await active(first,secondary.id,false,options)&&ticket===generation)return place(first,secondary.id,false,options);
        return false;
      }
      const same=key(primary)===app;
      // A second open window of the same app can occupy the other pane.
      // Never pull the current partner out of an existing group.
      const sibling=options?.zone!=='popup'&&options?.partner?.id;
      const secondary=same&&options?.zone==='popup'?primary:
        windows.find(w=>w.id!==first&&w.id!==sibling&&key(w)===app);
      if(!secondary&&sibling&&windows.some(w=>w.id===sibling&&key(w)===app))return false;
      // Recents uses null for the default split. Popup already reuses
      // primary. Only the browser handler may create a second window.
      if(!secondary&&same&&!another)return false;
      if(secondary){
        if(await active(first,secondary.id,started,options)&&ticket===generation)
          return place(first,secondary.id,started,options);
        if(!started)return false;
      }
      if(!started){
        if(!await active(first,null,false,options)||ticket!==generation||!await (same?another:launch)(app))return false;
        started=true;
      }
      if(ticket!==generation)return false;
      await sleep(i<6?145:275);
    }
    return false;
  }
  return {open,cancel};
};
