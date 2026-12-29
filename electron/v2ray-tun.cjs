const path=require('node:path');
const {execFile}=require('node:child_process');
const reasons={12:'stopped',13:'conflict',14:'missing',15:'denied',16:'cancelled',17:'timeout',18:'changed'};
function native(mode){
  return new Promise(resolve=>{
    execFile(path.join(__dirname,'../native/V2rayTun.exe'),[mode],{windowsHide:true,timeout:mode==='status'?5000:0},
      error=>resolve(error?.code));
  });
}
module.exports=function makeTun(run=native){
  let pending=false;
  async function status(){
    const code=await run('status');
    return {on:code===11?true:code===10?false:null,status:reasons[code]||([10,11].includes(code)?'ok':'error'),busy:pending};
  }
  return async function handle(op,target){
    if(op==='tun-status')return status();
    if(op!=='tun-set'||typeof target!=='boolean')return null;
    if(pending)return {status:'busy',busy:true};
    pending=true;
    try{
      const before=await status();
      if(before.on==null||before.on===target)return {...before,busy:false};
      const code=await run(target?'on':'off');
      const after=await status();
      const ok=code===(target?11:10)&&after.on===target;
      return {...after,busy:false,status:ok?'ok':reasons[code]||'error'};
    }finally{pending=false}
  };
};
