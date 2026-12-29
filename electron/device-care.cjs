const {execFile}=require('node:child_process');
const path=require('node:path');
module.exports=function create({choose,focused,copy}){
  const pending=new Map();
  let request=null,report=null;
  function run(args,token){
    return new Promise(done=>{
      const child=execFile(path.join(__dirname,'../native/DeviceCare.exe'),args,
        {timeout:token?26000:5000,windowsHide:true,maxBuffer:2097152,encoding:'utf8'},(error,out)=>{
          try{const data=error?null:JSON.parse(out);done(data?.status==='ok'?data:null)}catch{done(null)}
        });
      if(token)token.child=child;
    });
  }
  function cancel(){
    const active=request;
    request=null;report=null;
    if(active?.child?.exitCode===null&&!active.child.killed)active.child.kill();
  }
  async function care(action,arg){
    if(action==='summary'||action==='memory'){
      if(!pending.has(action))pending.set(action,run([action]).finally(()=>pending.delete(action)));
      return pending.get(action);
    }
    if(action==='cancel'){cancel();return true}
    if(!focused())return null;
    if(action==='copy'){
      if(!Number.isInteger(arg)||!report?.large?.[arg])return false;
      copy(report.large[arg].name);return true;
    }
    if(action!=='folder'||request||typeof arg!=='string'||!/^[A-Za-z]:\\$/.test(arg))return null;
    const token=request={};
    try{
      const disks=(await care('summary'))?.disks;
      if(request!==token||!disks?.some(d=>d.root===arg)||!focused())return null;
      const selected=await choose(arg);
      if(request!==token||!selected)return {status:'cancelled'};
      if(typeof selected!=='string'||!path.win32.isAbsolute(selected)||!selected.toLowerCase().startsWith(arg.toLowerCase()))
        return {status:'wrong-drive'};
      const result=await run(['folder',selected],token);
      if(request!==token)return null;
      if(result)report=result;
      return result;
    }finally{if(request===token)request=null}
  }
  return {care,cancel};
};
