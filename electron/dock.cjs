// Save stable app IDs only. Live handles are bound again on each activation.
const fs=require('fs');
const {decodeAction,actionTiles}=require('../src/actionShortcuts.mjs');
const {decodePair,pairTile}=require('../src/appPairs.mjs');
const {safeColor}=require('../src/folderColor.mjs');
module.exports=function favorites(file,seed){
  let saved=[],apps=new Map(),targets=new Map(),groups=new Map();
  const keyOK=id=>typeof id==='string'&&(/^(files|settings|calc|[a-f0-9]{16})$/.test(id)||!!decodePair(id)||!!decodeAction(id));
  const {copyPattern:copy,pinBase:base,freePin}=require('../src/dockInsert.mjs');
  const make=(id,name,color,members)=>({id,name:typeof name==='string'&&name.trim()?name.trim().slice(0,40):'Папка',
    color:safeColor(color),members:[...new Set(members)]});
  const fresh=()=>'folder:'+require('node:crypto').randomUUID();
  try{const ids=JSON.parse(fs.readFileSync(fs.existsSync(file)||!seed?file:seed,'utf8'));
    if(Array.isArray(ids))for(const value of ids){
      if(saved.length>=10)break;
      if(typeof value==='string'&&(keyOK(value)||copy.test(value))&&!saved.includes(value))saved.push(value);
      else if(typeof value?.id==='string'&&/^folder:[a-f0-9-]{36}$/.test(value.id)&&!groups.has(value.id)&&Array.isArray(value.members)){
        const group=make(value.id,value.name,value.color,value.members.filter(keyOK));
        if(group.members.length>=2){groups.set(group.id,group);saved.push(group.id);}
      }
    }
  }catch{}
  function catalog(entries,tiles){
    apps=new Map([...tiles,...actionTiles(tiles)].map(tile=>[tile.id,tile]));
    const aliases=new Map(tiles.flatMap(a=>(a.aliases||[]).map(old=>[old,a.id])));
    if(aliases.size){
      const resolve=k=>aliases.get(k)||k;
      const folders=new Map(groups);
      const next=saved.map(k=>{
        if(!groups.has(k))return resolve(k);
        const group=groups.get(k),members=[...new Set(group.members.map(resolve))];
        if(members.length===1)return members[0];
        folders.set(k,{...group,members});return k;
      });
      if(next.some((id,i)=>id!==saved[i])||[...groups.values()].some(g=>g.members.some(k=>aliases.has(k))))
        store([...new Set(next)],folders);
    }
    targets=new Map();
    const candidates=new Map();
    for(const a of entries){
      if(a.arguments&&a.target){
        const file=a.target.toLowerCase();
        candidates.set(file,candidates.has(file)?null:a.id);
      }
      if(a.target&&apps.get(a.id)?.multiInstance)targets.set(a.target.toLowerCase(),a.id);
      if(a.aumid)targets.set(a.aumid.toLowerCase(),a.id);
      if(a.target&&!a.arguments&&!targets.has(a.target.toLowerCase()))targets.set(a.target.toLowerCase(),a.id);
    }
    for(const [file,id] of candidates){
      if(id&&!targets.has(file)&&!/(?:powershell|pwsh|cmd|mshta|rundll32|wscript|cscript|chrome_proxy|msedge_proxy|electron)\.exe$/i.test(file))targets.set(file,id);
    }
  }
  function tile(id){return apps.get(base(id))||pairTile(id,apps);}
  function store(ids,folders){
    if(ids.length>10||new Set(ids).size!==ids.length)return false;
    const next=new Map(ids.filter(k=>folders.has(k)).map(k=>[k,folders.get(k)]));
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(ids.map(k=>next.get(k)||k)));fs.renameSync(file+'.tmp',file);
      saved=ids.slice();groups=next;return true;
    }catch{return false;}
  }
  function set(ids){
    if(!Array.isArray(ids)||ids.some(id=>!groups.has(id)&&!(copy.test(id)&&saved.includes(id))&&!apps.has(id)&&(!decodePair(id)||!saved.includes(id)&&tile(id).missing)))return false;
    return store(ids,groups);
  }
  const available=id=>keyOK(id)&&!!tile(id)&&!tile(id).missing;
  function folderEdit(action,target,data){
    const ids=saved.slice(),next=new Map(groups),g=groups.get(target);
    const at=ids.indexOf(target);
    if(action==='pin'){
      if(!Array.isArray(data?.members)||!data.members.every(available))return false;
      const entry=make(fresh(),data.name,data.color,data.members);
      if(entry.members.length<2)return false;
      const index=data.before==null?ids.length:ids.indexOf(data.before);
      if(index<0)return false;
      next.set(entry.id,entry);ids.splice(index,0,entry.id);
    }else if(at<0)return false;
    else if(action==='include'){
      const items=Array.isArray(data)?data:[data];
      if(!items.length||items.length>100||!items.every(available))return false;
      const current=g?.members||[base(target)];
      const entry=make(g?.id||fresh(),g?.name,g?.color,[...current,...items]);
      if(entry.members.length===current.length)return false;
      next.set(entry.id,entry);ids[at]=entry.id;
    }
    else if(action==='combine'){
      if(!ids.includes(data)||data===target)return false;
      const origin=g||groups.get(data);
      const entry=make(origin?.id||fresh(),origin?.name,origin?.color,[...(g?.members||[base(target)]),...(groups.get(data)?.members||[base(data)])]);
      if(entry.members.length<2)return false;
      next.set(entry.id,entry);
      ids.splice(ids.indexOf(data),1);
      ids[ids.indexOf(target)]=entry.id;
    }else if(!g)return false;
    else if(action==='update'){
      if(!Array.isArray(data?.members)||!g.members.every(k=>data.members.includes(k))||
        data.members.some(k=>!g.members.includes(k)&&!available(k)))return false;
      next.set(g.id,make(g.id,data.name,data.color,data.members));
    }else if(action==='split'){
      ids.splice(at,1,...g.members.filter(k=>!ids.includes(k)));
    }else if(action==='extract'||action==='unpinMember'){
      if(!g.members.includes(data))return false;
      const remaining=g.members.filter(k=>k!==data);
      if(remaining.length>1)next.set(g.id,{...g,members:remaining});
      else ids.splice(at,1,...remaining.filter(k=>!ids.includes(k)));
      if(action==='extract'&&!ids.includes(data))ids.splice(at+1,0,data);
    }else return false;
    return store(ids,next);
  }
  function key(system,w){
    return system||targets.get(w.appId?.toLowerCase())||targets.get(w.file?.toLowerCase());
  }
  function list(){
    return saved.map(id=>{
      const g=groups.get(id);
      const app=tile(id);
      if(g)return {...g,children:g.members.map(tile).filter(Boolean)};
      return app&&copy.test(id)?{...app,id,baseKey:base(id)}:app;
    }).filter(Boolean).map(a=>({
      id:'saved:'+a.id,appKey:a.id,name:a.name,icon:a.icon,
      ...(a.command?{command:a.command,owner:a.owner,ownerIcon:a.ownerIcon,ownerName:a.ownerName}:{}),
      ...(a.actions?.length?{actions:a.actions}:{}),
      ...(a.members?{members:a.members,color:a.color,children:a.children}:{}),
      ...(a.parts?{parts:a.parts,axis:a.axis,shape:a.shape,missing:a.missing}:{}),
      ...(a.baseKey?{baseKey:a.baseKey}:{}),
      system:['settings','files','calc'].includes(a.baseKey||a.id)?a.baseKey||a.id:null
    }));
  }
  function removeApps(removed){
    const {removedTile,pruneFolder}=require('../src/uninstalled.mjs');
    const next=new Map(groups),ids=[];
    let changed=false;
    for(const id of saved){
      if(removedTile(removed,base(id))){changed=true;continue}
      const g=groups.get(id);
      const trimmed=g&&pruneFolder(g,removed);
      if(!g||trimmed===g){ids.push(id);continue}
      changed=true;
      if(trimmed?.members){next.set(id,trimmed);ids.push(id)}
      else if(trimmed&&!saved.includes(trimmed)&&!ids.includes(trimmed))ids.push(trimmed);
    }
    return !changed||store(ids,next);
  }
  function unpin(id){
    return saved.includes(id)&&store(saved.filter(k=>k!==id),groups);
  }
  function insertCopy(ids,key){
    if(!Array.isArray(ids)||ids.length>10||typeof key!=='string'||!copy.test(key))return false;
    const app=base(key),index=ids.indexOf(key);
    if(!apps.has(app)||!saved.includes(app)||key!==freePin(saved,app)||index<0)return false;
    const original=ids.filter(k=>k!==key);
    if(original.length!==ids.length-1||original.length!==saved.length||original.some((k,i)=>k!==saved[i]))return false;
    return store(ids,groups);
  }
  function addWindow(id){
    if(!saved.includes(id)||!apps.has(base(id))||saved.length>=10)return;
    const key=freePin(saved,base(id));
    if(!key)return;
    const pins=saved.slice();
    pins.splice(pins.lastIndexOf(id)+1,0,key);
    if(copy.test(key)&&store(pins,groups))return key;
  }
  return {catalog,key,list,tile,set,insertCopy,folderEdit,unpin,base,addWindow,removeApps,has:id=>saved.includes(id)&&(groups.has(id)||!!tile(id))};
};
