const path=require('node:path');
const {execFile}=require('node:child_process');
module.exports=()=>{
  let active;
  const stop=()=>{if(active&&active.exitCode==null)active.kill();active=null};
  const read=(id,days)=>{
    if(typeof id!=='string'||id.length>4096||!/^[a-zA-Z0-9+/=]*$/.test(id)||![1,7,30].includes(days))return null;
    stop();
    return new Promise(done=>{
      const child=active=execFile(path.join(__dirname,'../native/NetworkUsage.exe'),[String(days)],
        {windowsHide:true,timeout:8500,maxBuffer:2*1024*1024,encoding:'utf8'},(err,out)=>{
          if(active!==child)return done(null);
          active=null;
          try{done(err?null:JSON.parse(out))}catch{done(null)}
        });
      child.stdin.on('error',()=>{});
      child.stdin.end(id+'\n','ascii');
    });
  };
  return {read,stop};
};
module.exports.icons=(names,catalog,lookup)=>{
  if(!Array.isArray(names)||names.length>24||!names.every(s=>typeof s==='string'&&s.length<=150))return [];
  const match=new Map();
  for(const item of catalog){
    if(!item.icon?.startsWith('data:image/'))continue;
    const row=lookup(item.id);
    const target=row?.target;
    const exe=typeof target==='string'&&/\.exe$/i.test(target)&&!row.arguments?path.win32.basename(target).slice(0,-4):'';
    const family=row?.aumid?.split('!')[0].split('_')[0];
    for(const alias of [item.name,family,exe]){
      if(!alias)continue;
      const key=alias.toLowerCase();
      if(match.has(key)&&match.get(key)?.id!==item.id)match.set(key,null);
      else match.set(key,item);
    }
  }
  return names.flatMap(name=>{
    const row=match.get(name.toLowerCase());
    return row?[[name,row.name,row.icon]]:[];
  });
};
