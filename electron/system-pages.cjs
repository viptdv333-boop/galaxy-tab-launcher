const {execFile}=require('node:child_process');
const path=require('node:path');
const read=op=>new Promise(resolve=>{
  execFile(path.join(__dirname,'../native/SystemPages.exe'),[op],
    {windowsHide:true,timeout:op==='scan'?180000:19000,maxBuffer:16*1024*1024,encoding:'utf8'},
    (err,out)=>{
      if(err)return resolve({error:err.killed?'timeout':'unavailable'});
      try{resolve(JSON.parse(out))}catch{resolve({error:'unavailable'})}
    });
});
// A long search stays with the shell when the user leaves the page. Polling
// must never start an online search or queue another one on a second tap.
module.exports=function create(run=read,now=Date.now){
  let task=null,report=null,cached=null;
  const pending=new Map();
  const same=op=>{
    if(!pending.has(op))pending.set(op,Promise.resolve().then(()=>run(op))
      .catch(()=>({error:'unavailable'})).finally(()=>pending.delete(op)));
    return pending.get(op);
  };
  function state(){
    if(task)return {busy:true};
    if(report&&now()-report.at<30*60*1000)return report;
    return null;
  }
  async function scan(){
    if(pending.has('cached'))await pending.get('cached');
    const value=await same('scan');
    cached=null;
    report={...value,busy:false,at:now()};
  }
  return async op=>{
    if(op==='account'||op==='status'||op==='history')return same(op);
    if(op==='scan'){
      if(!task)task=scan().finally(()=>{task=null});
      return {busy:true};
    }
    if(op==='available'){
      if(state())return state();
      if(!cached||now()-cached.at>60000){
        const local=await same('cached');
        cached={...local,busy:false,at:now()};
      }
      return state()||cached;
    }
    return null;
  };
};
