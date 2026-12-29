// The persistent file is data only. Nothing in it is ever used as a command,
// a path, a window handle, or as the sole source of a launch target.
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const validHash=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const validKey=k=>typeof k==='string'&&/^(?:[0-9a-f]{16}|files|settings|calc)$/.test(k);
const validDesk=n=>Number.isInteger(n)&&n>0&&n<=4;
function instance(w){
  if(!w||!/^\d+-\d+$/.test(w.id)||typeof w.instance!=='string'||!/^[0-9a-f]{16}\.[0-9a-f]+\..+$/i.test(w.instance))return null;
  return digest([w.id,w.instance]);
}
function signature(app){
  if(!app||!validKey(app.id))return null;
  if(['settings','files','calc'].includes(app.id))return digest([app.id]);
  if(app.steam||app.arguments||!app.aumid&&!/\.exe$/i.test(app.target||''))return null;
  if(/(?:uninst|unins\d+|setup|installer|updater|uninstall|удалени|установщик)/i.test([app.name,app.target,app.source].join(' ')))return null;
  if(/(?:^|[\\/])(?:cmd|conhost|pwsh|powershell|msiexec|rundll32|regsvr32|mshta|cscript|wscript|shutdown|pythonw?|node|electron)\.exe$/i.test(app.target||''))return null;
  return digest([app.id,app.aumid,app.target,app.source,app.workingDirectory]);
}
module.exports=function deskSession({file,key,find,report=()=>{}}){
  const entries=new Map(),seen=new Map(),attempts=new Set();
  let auto=false,dirty=false,persisted='',fault=false;
  try{
    const stat=fs.statSync(file);
    if(stat.size>196608)throw Error();
    const obj=JSON.parse(fs.readFileSync(file,'utf8'));
    if(obj?.version===1&&Array.isArray(obj.entries)){
      auto=obj.auto===true;
      for(const row of obj.entries.slice(0,512)){
        if(!validHash(row?.token)||!validDesk(row.desk))continue;
        const item={token:row.token,desk:row.desk};
        if(validKey(row.key)&&validHash(row.signature))Object.assign(item,{key:row.key,signature:row.signature});
        entries.set(row.token,item);
      }
    }
  }catch(e){if(e.code!=='ENOENT')report('read');}
  function flush(){
    if(!dirty)return true;
    const text=JSON.stringify({version:1,auto,entries:[...entries.values()].slice(-512)});
    if(text!==persisted)try{
      fs.writeFileSync(file+'.tmp',text,{encoding:'utf8',mode:0o600});
      fs.renameSync(file+'.tmp',file);persisted=text;fault=false;
    }catch{
      if(!fault)report('write');
      fault=true;return false;
    }
    dirty=false;return true;
  }
  function dropToken(token){
    if(entries.delete(token)){attempts.delete(token);dirty=true;}
  }
  function assign(id,desk){
    const live=seen.get(id);
    if(!live?.token)return;
    if(!desk){dropToken(live.token);return;}
    const prior=entries.get(live.token);
    if(prior?.desk===desk&&(!live.signature||prior.signature===live.signature))return;
    const row={token:live.token,desk};
    if(live.signature){
      row.key=live.key;row.signature=live.signature;
      // A manually launched replacement can take its own slot. Never merge
      // two different live windows that happen to belong to one application.
      const known=new Set([...seen.values()].map(v=>v.token));
      for(const saved of entries.values())if(saved.desk===desk&&saved.signature===row.signature&&!known.has(saved.token)){
        dropToken(saved.token);break;
      }
    }
    entries.set(row.token,row);dirty=true;
  }
  function observe(rows,attach,desk){
    const now=new Map();
    for(const w of rows){
      const token=instance(w),appKey=key(w);
      const app=validKey(appKey)?find(appKey):null;
      now.set(w.id,{token,key:appKey,signature:signature(app)});
    }
    for(const [id,prior] of seen){
      const live=now.get(id);
      if(live&&(!live.token||!prior.token||live.token===prior.token)){
        if(!live.token)live.token=prior.token;
        continue;
      }
      // Once a window actually present in this session disappears, do not relaunch it.
      dropToken(prior.token);
      attach(id,0);
    }
    seen.clear();
    for(const [id,live] of now)seen.set(id,live);
    if(!auto){
      const present=new Set([...seen.values()].map(row=>row.token));
      for(const token of entries.keys())if(!present.has(token))dropToken(token);
    }
    for(const [id,live] of seen){
      const saved=entries.get(live.token);
      if(saved&&!desk(id))attach(id,saved.desk);
      if(desk(id))assign(id,desk(id));
    }
    flush();
  }
  function available(n){
    if(!auto||!validDesk(n))return [];
    const live=new Set([...seen.values()].map(v=>v.key));
    const bound=new Set([...seen.values()].map(v=>v.token));
    const counts=new Map();
    for(const it of entries.values())if(it.key)counts.set(it.key,(counts.get(it.key)||0)+1);
    const result=[];
    for(const it of entries.values()){
      if(it.desk!==n||!it.key||counts.get(it.key)!==1||live.has(it.key)||bound.has(it.token)||attempts.has(it.token))continue;
      const app=find(it.key);
      if(app&&it.signature===signature(app))result.push({id:it.key,token:it.token});
    }
    return result;
  }
  return {observe,assign,flush,available,
    get auto(){return auto},
    configure(value){
      if(typeof value!=='boolean')return false;
      const prior=auto;auto=value;dirty=true;
      if(flush())return true;
      auto=prior;return false;
    },
    claim(n,key){
      const slot=available(n).find(v=>v.id===key);
      if(!slot)return false;
      attempts.add(slot.token);return true;
    },
    release(n,k){for(const it of entries.values())if(it.desk===n&&it.key===k)attempts.delete(it.token)},
    drop(n){for(const it of entries.values())if(it.desk===n)dropToken(it.token);}
  };
};

module.exports.windowToken=instance;
