// The file browser supplies a validated path over its private parent channel.
// Only the Home renderer gets the resulting encrypted shortcut, never the path.
const {randomUUID}=require('node:crypto');
module.exports=function pins({ipcMain,desktop,homeFiles}){
  let pending;
  ipcMain.on('tablet-pin-answer',(event,id,status)=>{
    if(!pending||pending.id!==id||event.sender!==pending.wc||event.senderFrame!==pending.wc.mainFrame)return;
    pending.finish(['added','exists','locked','busy'].includes(status)?status:'unavailable');
  });
  let moving;
  ipcMain.handle('tablet-file-changes',async(event,id,links)=>{
    const job=moving;
    if(!job||job.id!==id||job.sent||event.sender!==job.wc||event.senderFrame!==job.wc.mainFrame)return null;
    job.sent=true;
    const result=await homeFiles.relocate(job.changes,links);
    return moving===job?result:null;
  });
  ipcMain.on('tablet-file-changes-done',(event,id,ok)=>{
    if(!moving||moving.id!==id||event.sender!==moving.wc||event.senderFrame!==moving.wc.mainFrame)return;
    moving.finish(moving.sent&&ok===true);
  });
  function pin(file){return add(file)}
  pin.relocate=changes=>{
    const host=desktop();
    if(moving||!host||host.isDestroyed()||host.webContents.isLoadingMainFrame())return false;
    const wc=host.webContents,id=randomUUID();
    return new Promise(resolve=>{
      const finish=ok=>{
        if(moving?.id!==id)return;
        clearTimeout(timer);moving=null;
        wc.removeListener('destroyed',cancel);
        resolve(ok);
      };
      const cancel=()=>finish(false);
      const timer=setTimeout(cancel,12000);
      moving={id,wc,finish,changes};
      wc.once('destroyed',cancel);
      try{wc.send('tablet-file-changed',id)}catch{cancel()}
    });
  };
  async function add(file){
    if(typeof file!=='string'||pending)return {error:'busy'};
    const host=desktop();
    if(!host||host.isDestroyed())return {error:'unavailable'};
    const tile=await homeFiles(null,'drop',[file]);
    if(!tile?.items?.length)return {error:'format'};
    if(pending||host!==desktop()||host.isDestroyed()||host.webContents.isLoadingMainFrame())return {error:'busy'};
    const wc=host.webContents,id=randomUUID();
    return new Promise(resolve=>{
      const finish=status=>{
        if(pending?.id!==id)return;
        clearTimeout(timer);pending=null;
        wc.removeListener('destroyed',cancel);
        resolve(status==='added'||status==='exists'?{ok:true,status}:{error:status});
      };
      const cancel=()=>finish('unavailable');
      const timer=setTimeout(cancel,4000);
      pending={id,wc,finish};
      wc.once('destroyed',cancel);
      try{wc.send('tablet-file-pin',id,tile.items[0])}catch{cancel()}
    });
  }
  return pin;
};
