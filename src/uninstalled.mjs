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
