import {safeColor} from './folderColor.mjs';
import {decodePair} from './appPairs.mjs';

const appKey=id=>typeof id==='string'&&/^(files|calc|settings|[a-f0-9]{16})$/.test(id);
export function structure(items,folders=[]){
  if(!Array.isArray(items)||!Array.isArray(folders))return null;
  const pins=[],groups=[],used=new Set(),byId=new Map();
  for(const f of folders){
    if(typeof f?.id!=='string'||!/^edge:[0-9a-f]{16}$/.test(f.id)||!Array.isArray(f.members))continue;
    byId.set(f.id,f);
  }
  for(const id of items){
    if(pins.length===22)break;
    if(used.has(id))continue;
    const f=byId.get(id);
    if(f){
      const members=[...new Set(f.members.filter(k=>appKey(k)&&!used.has(k)))];
      if(members.length<2)continue;
      for(const key of members)used.add(key);
      groups.push({id,members,name:typeof f.name==='string'?f.name.trim().slice(0,40):'',
        color:safeColor(f.color)});
    }else if(!appKey(id)&&!decodePair(id))continue;
    used.add(id);pins.push(id);
  }
  return {items:pins,folders:groups};
}
export function appKeys(p){
  const groups=new Map((p.folders||[]).map(f=>[f.id,f.members]));
  return new Set(p.items.flatMap(id=>groups.get(id)||[id]));
}
// A folder occupies the original pin's position and absorbs other selected pins.
export function groupPins(p,folder){
  const {id,members}=folder;
  if(members.length<2)return null;
  const replace=p.items.includes(id)?id:members[0];
  const items=p.items.filter(k=>k===replace||!members.includes(k)).map(k=>k===replace?id:k);
  if(!items.includes(id))items.push(id);
  if(items.length>22)return null;
  return {items,folders:[...(p.folders||[]).filter(f=>f.id!==id),folder]};
}
export function extractPin(p,folder,key){
  if(!folder.members.includes(key)||p.items.length>=22)return null;
  const members=folder.members.filter(k=>k!==key);
  const items=p.items.flatMap(k=>k===folder.id?[members.length>1?folder.id:members[0],key]:[k]);
  const folders=p.folders.filter(f=>f.id!==folder.id);
  if(members.length>1)folders.push({...folder,members});
  return {items,folders};
}
export function unpack(p,folder){
  const items=p.items.flatMap(k=>k===folder.id?folder.members:[k]);
  return items.length>22?null:{items,folders:p.folders.filter(f=>f.id!==folder.id)};
}
