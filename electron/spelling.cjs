const {Worker}=require('node:worker_threads');
const path=require('node:path');
let worker,serial=0;
const pending=new Map();
function close(){
  const w=worker;worker=null;
  for(const p of pending.values()){clearTimeout(p.timer);p.resolve(null)}
  pending.clear();w?.terminate();
}
module.exports=function suggest(word,lang){
  if(!['ru','en'].includes(lang)||typeof word!=='string'||word.length<2||word.length>32||
     !(lang==='ru'?/^[а-яё]+$/i:/^[a-z]+$/i).test(word))return Promise.resolve(null);
  if(!worker){
    worker=new Worker(path.join(__dirname,'spelling-worker.cjs'));
    const current=worker;
    worker.on('message',({id,result})=>{
      const p=pending.get(id);if(p){clearTimeout(p.timer);pending.delete(id);p.resolve(result)}
    });
    worker.on('error',()=>{if(worker===current)close()});
    worker.on('exit',()=>{if(worker===current)close()});
    worker.unref();
  }
  return new Promise(resolve=>{
    const id=++serial;
    const timer=setTimeout(()=>{if(pending.delete(id))resolve(null)},12000);
    pending.set(id,{resolve,timer});worker.postMessage({id,word,lang});
  });
};
