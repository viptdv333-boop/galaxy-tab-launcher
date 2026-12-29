// Only one list or status read per type is in flight. If the helper
// restarts or becomes unavailable we can still fall back to a one-off read.
let current,seq=0;
const waiting=new Map(),pending=new Map();
function attach(child,onFocus,onEdge){
  current=child;
  const end=()=>{
    if(child!==current)return;
    current=null;
    for(const finish of [...waiting.values()])finish(null);
  };
  child.stdin.on('error',end);
  child.on('exit',end);
  child.on('error',end);
  require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
    if(child!==current)return;
    if(/^\d+-\d+$/.test(line))return onFocus(line);
    if(line.startsWith('corner '))return onEdge?.(line.split(' ').slice(1));
    if(!line.startsWith('reply '))return;
    const sep=line.indexOf(' ',6);
    const finish=waiting.get(Number(line.slice(6,sep)));
    if(finish)try{finish(JSON.parse(line.slice(sep+1)));}catch{finish(null);}
  });
  child.stdin.unref();
  child.stdout.unref();
}
function read(kind,fallback){
  if(pending.has(kind))return pending.get(kind);
  const request=new Promise(resolve=>{
    if(!current?.stdin.writable)return resolve(null);
    const id=++seq;
    const finish=data=>{clearTimeout(timer);waiting.delete(id);resolve(data)};
    const timer=setTimeout(()=>finish(null),1800);
    waiting.set(id,finish);
    current.stdin.write(id+' '+kind+'\n');
  }).then(value=>value??fallback()).finally(()=>pending.delete(kind));
  pending.set(kind,request);
  return request;
}
module.exports={read,attach};