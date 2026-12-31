// The navigation promise settles before React necessarily commits its UI.
function surfaceRecovery(win,{load,verify=()=>true,fail,log,now=Date.now,set=setTimeout,clear=clearTimeout}){
  const contents=win.webContents;
  let failures=[],timer,deadline,probe,epoch=0,recovering=false,disposed=false;
  const cancel=()=>{clear(timer);timer=null};
  const done=()=>{
    epoch++;cancel();clear(deadline);clear(probe);
    deadline=probe=null;recovering=false;
  };
  function dispose(){
    if(disposed)return;
    disposed=true;done();
    for(const target of [win,contents]){
      target.removeListener('unresponsive',hang);
      target.removeListener('responsive',cancel);
    }
    contents.removeListener('render-process-gone',gone);
    contents.removeListener('ipc-message',onMessage);
    win.removeListener('closed',dispose);
  }
  function stop(reason){
    if(disposed||win.isDestroyed())return;
    dispose();log('surface '+reason);fail();
  }
  function recover(reason){
    if(disposed||win.isDestroyed())return;
    done();
    const time=now();
    failures=failures.filter(t=>time-t<60000);
    if(failures.length>=2)return stop('retry limit');
    failures.push(time);
    log('surface '+reason+' attempt '+failures.length);
    recovering=true;
    const token=epoch;
    const live=()=>token===epoch&&!disposed&&!win.isDestroyed();
    const retry=()=>{if(live())recover('load failed')};
    const check=async()=>{
      if(!live())return;
      let ready=false;
      try{ready=await verify()}catch{}
      if(!live())return;
      if(ready){done();log('surface restored');}
      else probe=set(check,250);
    };
    deadline=set(()=>{if(live())stop('recovery timeout')},15000);
    Promise.resolve().then(()=>live()&&load()).then(check,retry);
  }
  function hang(){
    if(!recovering&&!disposed&&!timer)timer=set(()=>recover('unresponsive'),20000);
  }
  function gone(_,info){if(info.reason!=='clean-exit')recover(info.reason)}
  for(const target of [win,contents]){
    target.on('unresponsive',hang);
    target.on('responsive',cancel);
  }
  function onMessage(event,channel){
    if(channel==='android-shell:empty-surface'&&event.senderFrame&&event.senderFrame===contents.mainFrame)
      recover('empty UI');
  }
  contents.on('ipc-message',onMessage);
  contents.on('render-process-gone',gone);
  win.once('closed',dispose);
  return {dispose};
}
// Navigating to an identical file URL with a hash may be treated as an
// in-page navigation. A live but empty document needs a full reload.
function reloadSurface(win,file,hash){
  const wc=win.webContents;
  if(wc.isCrashed()||!wc.getURL())return win.loadFile(file,{hash});
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{
      wc.removeListener('did-finish-load',loaded);
      wc.removeListener('render-process-gone',lost);
      wc.removeListener('destroyed',lost);
    };
    function loaded(){cleanup();resolve()}
    function lost(){cleanup();reject(Error('Reload interrupted'))}
    wc.once('did-finish-load',loaded);
    wc.once('render-process-gone',lost);
    wc.once('destroyed',lost);
    try{wc.reload()}catch{lost()}
  });
}
module.exports={surfaceRecovery,reloadSurface};
