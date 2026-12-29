// Only regular apps can have independent slots. Shortcut actions, saved
// groups and folders have their own identity and insertion rules.
export const copyPattern=/^pin([1-9]|10):(files|settings|calc|[a-f0-9]{16})$/;
export const pinBase=id=>copyPattern.exec(id)?.[2]||id;
export function freePin(keys,app){
  if(typeof app!=='string'||!copyPattern.test('pin1:'+app))return;
  for(let n=1;n<=10;n++){
    const key='pin'+n+':'+app;
    if(!keys.includes(key))return key;
  }
}

// Coordinates belong to the dock before a preview opens up a gap. Keep that
// reference stable until the finger leaves the dock or releases the icons.
export function dockPlace(slots,keys,x){
  let before=null,center=null;
  let nearest=Infinity;
  for(const r of slots){
    if(!keys.includes(r.id)||r.right<=r.left)continue;
    const mid=(r.left+r.right)/2;
    if(x<mid&&mid<nearest){nearest=mid;before=r.id}
    if(Math.abs(x-mid)<(r.right-r.left)*.3)center=r;
  }
  return {before,center};
}

export function insertPins(list,items,before,key=id=>id){
  const at=before==null?-1:list.findIndex(item=>key(item)===before);
  return at===-1?[...list,...items]:[...list.slice(0,at),...items,...list.slice(at)];
}

export function previewPins(dock,preview){
  if(!preview?.items?.length||preview.items.length+dock.length>10)return dock;
  if(preview.items.some(a=>dock.some(b=>b.appKey===a.appKey)))return dock;
  return insertPins(dock,preview.items,preview.before,item=>item.appKey);
}
