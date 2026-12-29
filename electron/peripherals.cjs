const {execFile}=require('node:child_process');
const path=require('node:path');
const run=(action,id)=>new Promise(done=>{
  const child=execFile(path.join(__dirname,'../native/Peripherals.exe'),[action],{
    windowsHide:true,timeout:action==='usb'?4500:9000,encoding:'utf8'
  },(err,out)=>{
    try{done(err?null:JSON.parse(out))}catch{done(null)}
  });
  child.stdin.on('error',()=>{});
  child.stdin.end(id||'','ascii');
});
module.exports=(active,exec=run)=>{
  const pending=new Map();
  let issued=new Set();
  return (action,id)=>{
    const write=action==='default';
    if(write){
      if(!active()||pending.has('printers')||!issued.has(id)||typeof id!=='string'||!/^[a-zA-Z0-9+/=]{1,4096}$/.test(id))return null;
      issued.clear();
    }else if(!['usb','printers'].includes(action)||id!=null)return null;
    const key=write?'printers':action;
    if(pending.has(key))return pending.get(key);
    const task=exec(action,id).then(result=>{
      if(key==='printers'&&Array.isArray(result?.items))issued=new Set(result.items.map(row=>row.id));
      return result;
    }).catch(()=>null).finally(()=>pending.delete(key));
    pending.set(key,task);
    return task;
  };
};
