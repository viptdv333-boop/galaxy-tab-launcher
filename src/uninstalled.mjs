import {decodeAction} from './actionShortcuts.mjs';
import {decodePair} from './appPairs.mjs';

// Only consume verified uninstall events. Missing icons during discovery,
// temporary drives, hidden apps and cancelled uninstallers are not removals.
export function removedTile(ids,key){
  if(typeof key!=='string')return false;
  return ids.has(key)||ids.has(decodeAction(key)?.owner)||
    !!decodePair(key)?.keys.some(part=>ids.has(part));
}
export function pruneFolder(folder,ids){
  const members=folder.members.filter(id=>!removedTile(ids,id));
  if(members.length===folder.members.length)return folder;
  if(members.length<2)return members[0]||null;
  return {...folder,members};
}
export function prunePages(pages,ids){
  return pages.map(page=>{
    const collapsed=new Set();
    const next=page.map(item=>{
      if(item?.id?.startsWith('folder:')&&Array.isArray(item.members)){
        const group=pruneFolder(item,ids);
        if(!group?.members)collapsed.add(item.id);
        return group;
      }
      return removedTile(ids,item)?null:item;
    });
    return collapsed.size?next.map(item=>collapsed.has(item?.part)?null:item):next;
  });
}

// Preserve the first visible location of each merged shortcut, including folders.
// Unrelated manual copies and placeholders for temporarily absent drives survive.
export function canonicalPages(pages,aliases){
  if(!aliases.size)return pages;
  const targets=new Set(aliases.values()),seen=new Set();
  function resolve(k){
    const id=aliases.get(k)||k;
    if(!targets.has(id))return k;
    if(seen.has(id))return null;
    seen.add(id);
    return id;
  }
  return pages.map(page=>{
    const collapsed=new Set();
    const next=page.map(k=>{
      if(!Array.isArray(k?.members))return resolve(k);
      const members=k.members.map(resolve).filter(Boolean);
      if(members.length>=2)return {...k,members};
      collapsed.add(k.id);return members[0]||null;
    });
    return next.map(k=>k?.part&&collapsed.has(k.part)?null:k);
  });
}
