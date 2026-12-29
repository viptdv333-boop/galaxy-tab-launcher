const {execFile}=require('node:child_process');
const path=require('node:path');
const valid=key=>typeof key==='string'&&/^[A-F0-9]{64}$/.test(key);
function invoke(mode,keys=[]){
  return new Promise((resolve,reject)=>{
    const child=execFile(path.join(__dirname,'../native/TabletBin.exe'),[mode],{
      windowsHide:true,encoding:'utf8',maxBuffer:32*1024*1024,timeout:mode==='list'?30000:0
    },(error,data)=>{
      if(error)return reject(Error('bin'));
      try{resolve(JSON.parse(data))}catch{reject(Error('bin'))}
    });
    child.stdin.on('error',()=>{});
    child.stdin.end(keys.join('\n'));
  });
}
module.exports={
  async list(){
    const {rows,skipped}=await invoke('list');
    if(!Array.isArray(rows)||rows.some(r=>!valid(r.key)||!r.name||!r.parent))throw Error('bin');
    return {rows,skipped};
  },
  async commit(mode,keys){
    if(!['restore','purge'].includes(mode)||!keys.length||keys.length>50000||
       !keys.every(valid)||new Set(keys).size!==keys.length)throw Error('invalid');
    const {requested}=await invoke(mode,keys);
    const failures=keys.map(key=>requested[key]).filter(v=>v!=='ok');
    return {ok:!failures.length,done:keys.length-failures.length,failed:failures.length,error:failures[0]};
  }
};
