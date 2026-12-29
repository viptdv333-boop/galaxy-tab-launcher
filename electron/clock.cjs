const path=require('node:path'),fs=require('node:fs'),{execFile}=require('node:child_process');
const run=(exe,args)=>new Promise(resolve=>execFile(exe,args,{windowsHide:true,timeout:6500,encoding:'utf8'},(err,out)=>resolve(err?null:out)));
async function snapshot(){
  try{
    const data=JSON.parse(await run(path.join(__dirname,'../native/ClockInfo.exe'),[]));
    return Array.isArray(data?.zones)&&data.zones.length?data:null;
  }catch{return null}
}
const apply=async id=>await run(path.join(process.env.SystemRoot,'System32','tzutil.exe'),['/s',id])!==null;
function zoneAccess(focused,read=snapshot,write=apply){
  let inFlight,preview;
  return async(action,id)=>{
    if(action==='read'&&id==null){
      if(!inFlight)inFlight=read().then(data=>{preview=data;return data}).finally(()=>{inFlight=null});
      return inFlight;
    }
    if(action!=='zone'||inFlight||!focused()||typeof id!=='string'||!id||preview?.autoZone!==false||
        !preview.zones.some(z=>z.id===id)||preview.current===id)return null;
    const prior=preview.current;
    preview=null;
    inFlight=(async()=>{
      const fresh=await read();
      if(fresh?.autoZone!==false||fresh.current!==prior||!fresh.zones.some(z=>z.id===id)||!focused())return null;
      const ok=await write(id);
      preview=await read();
      return preview&&{...preview,changed:ok&&preview.current===id};
    })().finally(()=>{inFlight=null});
    return inFlight;
  };
}
function formatStore(file,broadcast){
  let value=true;
  try{value=JSON.parse(fs.readFileSync(file,'utf8')).h24!==false}catch{}
  return next=>{
    if(next===undefined)return {h24:value};
    if(typeof next!=='boolean')return null;
    if(next!==value){
      try{
        fs.writeFileSync(file+'.tmp',JSON.stringify({h24:next}));
        fs.renameSync(file+'.tmp',file);
      }catch{return null}
      value=next;broadcast(value);
    }
    return {h24:value};
  };
}
module.exports={zoneAccess,formatStore};
