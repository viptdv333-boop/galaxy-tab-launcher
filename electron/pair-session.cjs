// Only identify surviving windows in a fresh inventory. A record is never
// a source of commands, app keys, native handles or workspace assignments.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {windowToken}=require('./desk-session.cjs');
const {decodePair}=require('../src/appPairs.mjs');
const hash=id=>createHash('sha256').update(id).digest('hex');
const valid=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const scope=n=>Number.isInteger(n)&&n>=0&&n<=4;
const limit=640; // 128 layouts per workspace on average
module.exports=function pairSession({file,report=()=>{}}){
  const bindings=new Map();
  let dirty=false;
  try{
    if(fs.statSync(file).size>262144)throw Error();
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(data?.version!==1||!Array.isArray(data.entries))throw Error();
    for(const e of data.entries.slice(-limit)){
      if(!valid(e?.group)||!scope(e.desk)||!Array.isArray(e.slots)||
          ![2,3].includes(e.slots.length)||!e.slots.every(t=>t===null||valid(t)))continue;
      const live=e.slots.filter(Boolean);
      if(!live.length||new Set(live).size!==live.length)continue;
      bindings.set(e.group+':'+e.desk,{group:e.group,desk:e.desk,slots:e.slots});
    }
  }catch(e){if(e.code!=='ENOENT')report('read')}
  function flush(){
    if(!dirty)return;
    try{
      const text=JSON.stringify({version:1,entries:[...bindings.values()]});
      fs.writeFileSync(file+'.tmp',text,{mode:0o600});
      fs.renameSync(file+'.tmp',file);
      dirty=false;
    }catch{report('write')}
  }
  function remember(id,desk,rows){
    if(!scope(desk)||decodePair(id)?.keys.length!==rows.length)return;
    const group=hash(id),k=group+':'+desk,slots=rows.map(windowToken);
    const old=bindings.get(k);
    if(!slots.some(Boolean)){
      if(!bindings.delete(k))return;
    }else{
      if(old&&slots.every((t,i)=>old.slots[i]===t))return flush();
      bindings.delete(k);
      bindings.set(k,{group,desk,slots});
      if(bindings.size>limit)bindings.delete(bindings.keys().next().value);
    }
    dirty=true;flush();
  }
  function match(id,desk,rows){
    const meta=decodePair(id);
    if(!meta||!scope(desk))return;
    const entry=bindings.get(hash(id)+':'+desk);
    if(entry?.slots.length!==meta.keys.length)return;
    const live=new Map();
    for(const w of rows){
      const t=windowToken(w);
      if(t)live.set(t,w);
    }
    return entry.slots.map(t=>live.get(t)||null);
  }
  function drop(desk){
    for(const [key,entry] of bindings)if(entry.desk===desk){bindings.delete(key);dirty=true}
    flush();
  }
  return {remember,match,drop};
};
