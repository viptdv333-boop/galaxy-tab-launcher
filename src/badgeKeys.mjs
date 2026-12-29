import {decodePair} from './appPairs.mjs';

// A folder may show the same app on its own, in pairs and in multi-window layouts.
// Walk visible tiles first, so hidden children cannot contribute a count.
export function badgeKeys(tile,keys=new Set()){
  if(!tile)return keys;
  const children=tile.parts||tile.children||tile.members;
  if(children){
    for(const child of children)badgeKeys(child,keys);
  }else if(!tile.missing){
    const key=typeof tile==='string'?tile:tile.baseKey||tile.appKey||tile.id;
    if(typeof key==='string'&&key){
      const layout=decodePair(key);
      if(layout)for(const id of layout.keys)keys.add(id);
      else keys.add(key);
    }
  }
  return keys;
}
export function badgeCount(tile,counts){
  if(!counts.size)return 0;
  let total=0;
  for(const id of badgeKeys(tile))total+=counts.get(id)||0;
  return total;
}
