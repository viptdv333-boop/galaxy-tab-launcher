const {execFile}=require('node:child_process');
const path=require('node:path');
function execute(args){
  return new Promise(done=>execFile(path.join(__dirname,'../native/Energy.exe'),args,
    {windowsHide:true,encoding:'utf8',maxBuffer:2097152,timeout:args[0]==='history'?18000:5500},(error,out)=>{
      try{done(error?null:JSON.parse(out))}catch{done(null)}
    }));
}
module.exports=function energy(run=execute){
  let snapshot,read,writing,history,cache;
  const refresh=()=>{
    if(writing)return writing;
    if(!read)read=run(['read']).then(result=>snapshot=result).finally(()=>{read=null});
    return read;
  };
  return async(action,key,value,plan,previous)=>{
    if(action==='read')return refresh();
    if(action==='history'){
      if(cache&&Date.now()-cache.time<120000)return cache.result;
      if(!history)history=run(['history']).then(result=>{
        if(result?.status==='ok')cache={time:Date.now(),result};
        return result;
      }).finally(()=>{history=null});
      return history;
    }
    if(action!=='set'||writing||!['screenDC','screenAC','sleepDC','sleepAC','threshold'].includes(key)||
      !Number.isInteger(value)||!Number.isInteger(previous)||typeof plan!=='string')return null;
    if(read)await read;
    if(writing||!snapshot?.values||snapshot.plan!==plan||snapshot.values[key]!==previous||
       !snapshot[key==='threshold'?'levels':'seconds']?.includes(value))return {status:'stale'};
    writing=run(['set',key,String(value),String(previous),plan]).then(result=>snapshot=result).finally(()=>{writing=null});
    return writing;
  };
};
