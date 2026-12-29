const fs=require('node:fs');
const {structure,appKeys}=require('../src/edgeFolders.mjs');
const {panels}=require('../src/edgeTasks.mjs');
const initial={enabled:true,left:false,locked:false,position:42,length:118,width:7,opacity:52,color:0xe0e4ed,recents:true,labels:false,split:false};
function normalize(data,seed){
  const p={...initial};
  for(const key of ['enabled','left','locked','recents','labels','split'])
    if(typeof data?.[key]==='boolean')p[key]=data[key];
  for(const [key,lo,hi] of [['position',0,100],['length',64,240],['width',5,15],['opacity',10,100],['color',0,0xffffff]])
    if(Number.isInteger(data?.[key]))p[key]=Math.min(hi,Math.max(lo,data[key]));
  const items=Array.isArray(data?.items)?data.items:seed;
  return {...p,...panels(data),...structure(items,Array.isArray(data?.folders)?data.folders:[])};
}
function command(p){
  return ['side',+p.enabled,+p.left,p.position,p.length,p.width,p.opacity,+p.locked,p.color].join(':');
}
function moved(parts){
  if(parts.length!==2&&parts.length!==3||!/^\d{1,3}$/.test(parts[1])||Number(parts[1])>100)return null;
  const patch={position:Number(parts[1])};
  if(parts.length===3){
    if(!/^[01]$/.test(parts[2]))return null;
    patch.left=parts[2]==='1';
  }
  return patch;
}
module.exports=function(file,seed,available){
  let data;
  try{data=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  const get=()=>normalize(data,seed());
  function update(change){
    const old=get(),next=normalize({...old,...change},old.items);
    if(!change||typeof change!=='object')return false;
    for(const field of ['tasks','panels'])if(field in change){
      const list=change[field];
      if(!Array.isArray(list)||list.length!==next[field].length||list.some((k,i)=>next[field][i]!==k))return false;
    }
    if('items' in change||'folders' in change){
      if(!Array.isArray(change.items)||change.items.length!==next.items.length)return false;
      if('folders' in change&&(!Array.isArray(change.folders)||change.folders.length!==next.folders.length||
        next.folders.some(f=>{
          const raw=change.folders.find(r=>r?.id===f.id);
          return !raw||raw.members?.length!==f.members.length;
        })))return false;
      const known=appKeys(old);
      for(const key of appKeys(next))if(!known.has(key)&&!available(key))return false;
    }
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      fs.renameSync(file+'.tmp',file);data=next;
      return next;
    }catch{return false}
  }
  return {get,update,moved,command:()=>command(get())};
};
