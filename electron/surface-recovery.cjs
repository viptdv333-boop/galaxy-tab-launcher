// Recover only launcher-owned surfaces. Bound retries prevent crash loops.
function surfaceRecovery(win,{load,fail,log,now=Date.now,set=setTimeout,clear=clearTimeout}){
  let failures=[],timer,deadline,recovering=false,disposed=false;
  const cancel=()=>{clear(timer);timer=null;};
  const done=()=>{cancel();clear(deadline);deadline=null;recovering=false;};
  const recover=reason=>{
    if(disposed||win.isDestroyed()||recovering)return;
    cancel();
    const time=now();
    failures=failures.filter(t=>time-t<60000);
    failures.push(time);
    log('surface '+reason+' attempt '+failures.length);
    if(failures.length>2){fail();return;}
    recovering=true;
    deadline=set(()=>{log('surface recovery timeout');fail();},15000);
    Promise.resolve().then(load).catch(()=>{done();fail();});
  };
  win.webContents.on('unresponsive',()=>{if(!recovering&&!disposed&&!timer)timer=set(()=>recover('unresponsive'),20000);});
  win.webContents.on('responsive',cancel);
  win.webContents.on('did-finish-load',done);
  win.webContents.on('render-process-gone',(_,info)=>{if(info.reason!=='clean-exit')recover(info.reason);});
  win.once('closed',()=>{disposed=true;done();});
  return {dispose:()=>{disposed=true;done();}};
}
module.exports={surfaceRecovery};
