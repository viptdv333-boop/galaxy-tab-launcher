// Stored shortcuts contain catalog keys only. Never persist process IDs, launch paths or window titles.
export const fileWindowLimit=5;
export function newWindowChoices(apps,items,source,query){
  const counts=new Map();
  for(const item of items){
    const key=item.appKey||item.system;
    if(key)counts.set(key,(counts.get(key)||0)+1);
  }
  if(source&&!counts.has(source))counts.set(source,1);
  return apps.filter(a=>a.multiInstance&&counts.has(a.id)&&
    (a.id!=='files'||counts.get(a.id)<fileWindowLimit)&&query(a.name+' Новое окно'))
    .sort((a,b)=>Number(b.id===source)-Number(a.id===source));
}
const valid=id=>typeof id==='string'&&/^(files|settings|calc|[a-f0-9]{16})$/.test(id);
// Edge focus is a discrete position. Keep the ordinary resize range unchanged.
// The launcher can create independent My Files windows. Other repeated
// keys still need explicit multi-window support from the current catalog.
const repeatable=id=>id==='files'||/^[a-f0-9]{16}$/.test(id);
export const validPortion=n=>Number.isInteger(n)&&(n===100||n===900||(n>=220&&n<=780));
export function pairKey(a,b,axis,portion){
  if(!valid(a)||!valid(b)||a===b&&!repeatable(a)||!['x','y'].includes(axis)||
     !validPortion(portion))return null;
  return ['pair',a,b,axis,portion].join(':');
}
// Three panes use either parallel strips, or one full pane with two on
// its leading/trailing side. Keep legacy two-app shortcuts byte-for-byte.
export function trioKey(keys,axis,shape,cuts){
  if(!Array.isArray(keys)||keys.length!==3||!keys.every(valid)||
     keys.some((k,i)=>keys.indexOf(k)!==i&&!repeatable(k))||
     !['x','y'].includes(axis)||!['row','first','last'].includes(shape)||
     !Array.isArray(cuts)||cuts.length!==2||!cuts.every(n=>Number.isInteger(n)&&n>=100&&n<=900)||
     (shape==='row'&&cuts[1]-cuts[0]<100))return null;
  return ['pair',...keys,axis,shape,...cuts].join(':');
}
export function decodePair(id){
  if(typeof id!=='string'||!id.startsWith('pair:')||id.length>74)return null;
  const parts=id.split(':');
  if(parts.length===8){
    const keys=parts.slice(1,4),axis=parts[4],shape=parts[5],cuts=parts.slice(6).map(Number);
    return trioKey(keys,axis,shape,cuts)===id?{keys,axis,shape,cuts}:null;
  }
  if(parts.length!==5)return null;
  const [,a,b,axis,size]=id.split(':');
  const portion=Number(size);
  return pairKey(a,b,axis,portion)===id?{keys:[a,b],axis,portion}:null;
}
export function pairTile(id,apps){
  const meta=decodePair(id);
  if(!meta)return null;
  const parts=meta.keys.map(key=>apps.get(key)||{id:key,missing:true,name:'Недоступно'});
  return {id,name:parts.map(a=>a.name).join(' + '),parts,axis:meta.axis,shape:meta.shape,missing:parts.some(a=>a.missing)};
}
export function addPair(pages,home,key,locked){
  if(!decodePair(key)||!pages.length)return {error:'invalid'};
  const index=pages.findIndex(p=>p.some(k=>k===key||k?.members?.includes(key)));
  if(index!==-1)return {error:'duplicate',page:index};
  if(locked)return {error:'locked'};
  const next=pages.map(p=>p.slice());
  let page=next[home]?.includes(null)?home:next.findIndex(p=>p.includes(null));
  if(page<0){page=next.length;next.push(Array(pages[0].length).fill(null));}
  next[page][next[page].indexOf(null)]=key;
  return {pages:next,page};
}
