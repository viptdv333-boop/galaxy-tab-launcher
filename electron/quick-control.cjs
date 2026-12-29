const {execFile}=require('node:child_process');
const {shell}=require('electron');
const path=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=allowed=>require('./quick-state.cjs')(args=>new Promise(done=>{
  execFile(path.join(__dirname,'../native/QuickState.exe'),args,
    {windowsHide:true,timeout:args[0]==='hotspot'?16000:3800},(err,out)=>{
      try{done(err?null:JSON.parse(out));}catch{done(null);}
    });
}),async(win,probe)=>{
  win.startingControlCenter=true;
  try{
    await shell.openExternal('ms-controlcenter:');
    for(let i=0;i<5;i++){
      await sleep(160);
      if(win.isDestroyed()||!win.isVisible()||!allowed(win))return {status:'cancelled'};
      const result=await probe();
      if(result?.status!=='missing')return result;
    }
    return {status:'missing'};
  }catch{return {status:'unavailable'}}
  finally{
    win.startingControlCenter=false;
    if(!win.isDestroyed()&&win.isVisible()&&allowed(win)){
      const handle=win.getNativeWindowHandle().readBigUInt64LE().toString();
      // Reclaim focus only from the flyout we opened, never from a user app.
      await new Promise(done=>execFile(path.join(__dirname,'../native/QuickState.exe'),['return',handle],{windowsHide:true,timeout:1300},()=>done()));
    }
  }
});
