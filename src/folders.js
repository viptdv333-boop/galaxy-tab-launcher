export function isGroup(v){
  return !!v&&typeof v.id==='string'&&v.id.startsWith('folder:')&&Array.isArray(v.members);
}
export function groupOf(target,source){
  const members=[...new Set([...(isGroup(target)?target.members:[target]),...(isGroup(source)?source.members:[source])])];
  const base=isGroup(target)?target:isGroup(source)?source:{id:'folder:'+crypto.randomUUID(),name:'Папка',color:0};
  return {...base,members};
}
export function simplify(group){
  return group.members.length>1?group:group.members[0]||null;
}
// Drawer entries are independent of their desktop copies. Keep target metadata
// (including a 2x2 footprint) and flatten nested folders, once per member.
export function mergeTiles(target,items){
  if(!target||typeof target!=='string'&&!isGroup(target))return null;
  const members=new Set(isGroup(target)?target.members:[target]);
  const count=members.size;
  for(const item of items){
    if(isGroup(item))item.members.forEach(key=>members.add(key));
    else if(typeof item==='string')members.add(item);
    else return null;
  }
  if(members.size===count)return null;
  const base=isGroup(target)?target:{id:'folder:'+crypto.randomUUID(),name:'Папка',color:0};
  return {...base,members:[...members]};
}

export function copyToHome(pages,page,entries,at=-1,merge=false){
  const next=pages.map(p=>p.slice()),dest=next[page];
  if(!dest||!entries.length||entries.some(a=>!a?.id))return null;
  const tiles=entries.map(a=>isGroup(a)?{id:'folder:'+crypto.randomUUID(),name:a.name,color:a.color,members:a.members.slice()}:a.id);
  const matches=(x,tile)=>isGroup(tile)?isGroup(x)&&x.members.length===tile.members.length&&
    x.members.every((key,i)=>key===tile.members[i]):x===tile;
  if(merge&&dest[at]){
    if(tiles.length===1&&matches(dest[at],tiles[0]))return {pages,page,slots:[at]};
    const group=mergeTiles(dest[at],tiles);
    if(!group)return {pages,page,slots:[at]};
    const created=!isGroup(dest[at]);
    dest[at]=group;
    return {pages:next,page,created:created?group.id:null,slots:[at]};
  }
  let last=page,changed=false;
  // The held icon anchors the group. Keep its neighbours in reading order
  // from that slot, skipping occupied cells and wrapping to earlier holes.
  let cursor=at>=0&&at<dest.length?at:0;
  for(const tile of tiles){
    const same=x=>matches(x,tile);
    const existing=dest.findIndex(same);
    if(existing>=0){
      if(at<0||dest[existing]?.width||existing===cursor||dest[cursor]!==null)continue;
      dest[cursor]=dest[existing];dest[existing]=null;
      cursor=(cursor+1)%dest.length;changed=true;continue;
    }
    if(dest.includes(null)){
      while(dest[cursor]!==null)cursor=(cursor+1)%dest.length;
      dest[cursor]=tile;cursor=(cursor+1)%dest.length;
      changed=true;continue;
    }
    const other=next.findIndex(p=>p.some(same));
    if(other>=0){if(!changed)last=other;continue;}
    let free=-1;
    for(let i=1;i<next.length;i++){
      const n=(page+i)%next.length;
      if(next[n].includes(null)){free=n;break;}
    }
    if(free<0){free=next.length;next.push(Array(dest.length).fill(null));}
    next[free][next[free].indexOf(null)]=tile;
    last=free;changed=true;
  }
  const slots=next[last].flatMap((x,i)=>tiles.some(tile=>matches(x,tile))?[i]:[]);
  return {pages:changed?next:pages,page:last,slots};
}

export function moveShortcut(pages,from,page,index,combine){
  const next=pages.map(p=>p.slice());
  const source=next[from.page][from.index],dest=next[page][index];
  if(!source||source===dest||source.part||dest?.part||source.width===2)return pages;
  if(dest?.width===2)combine=true;
  next[from.page][from.index]=null;
  if(!dest)next[page][index]=source;
  else if(combine)next[page][index]=groupOf(dest,source);
  else{next[page][index]=source;next[from.page][from.index]=dest;}
  return next;
}
export function placeApp(pages,preferred,key){
  let n=pages[preferred].includes(null)?preferred:pages.findIndex(p=>p.includes(null));
  if(n<0){n=pages.length;pages.push(Array(pages[preferred].length).fill(null));}
  pages[n][pages[n].indexOf(null)]=key;
  return n;
}

// Move only on release. Work on a fresh copy, including the folder members,
// so a cancelled gesture or a disappearing target cannot lose the shortcut.
export function extractShortcut(pages,origin,key,page,index,cols){
  const source=pages[origin.page]?.findIndex(k=>k?.id===origin.id);
  const group=pages[origin.page]?.[source];
  if(!isGroup(group)||!group.members.includes(key)||!pages[page])return null;
  const next=pages.map(p=>p.slice());
  next[origin.page][source]=simplify({...group,members:group.members.filter(k=>k!==key)});
  if(!isGroup(next[origin.page][source])){
    next[origin.page]=next[origin.page].map(k=>k?.part===group.id?null:k);
  }
  const dest=next[page],over=dest[index];
  if(isGroup(over)&&over.id!==origin.id){
    dest[index]=groupOf(over,key);
    return {pages:next,page};
  }
  const existing=dest.indexOf(key);
  if(index>=0&&index<dest.length&&dest[index]===null){
    if(existing>=0)dest[existing]=null;
    dest[index]=key;
  }else if(existing<0){
    const distance=i=>Math.abs(i%cols-index%cols)+Math.abs(Math.floor(i/cols)-Math.floor(index/cols));
    const free=dest.map((v,i)=>v===null?i:-1).filter(i=>i>=0);
    if(index>=0&&free.length)dest[free.sort((a,b)=>distance(a)-distance(b))[0]]=key;
    else{
      if(!free.length){
        page=next.findIndex(p=>p.includes(null)&&!p.includes(key));
        if(page<0){page=next.length;next.push(Array(dest.length).fill(null));}
      }
      next[page][next[page].indexOf(null)]=key;
    }
  }
  return {pages:next,page};
}
export function extractDrawer(groups,origin,key,target){
  const folder=groups.find(g=>g.id===origin.id);
  if(!folder?.members.includes(key))return null;
  return groups.flatMap(g=>{
    if(g.id===origin.id){
      const members=g.members.filter(k=>k!==key);
      return members.length>1?[{...g,members}]:[];
    }
    return [g.id===target?groupOf(g,key):g];
  });
}

// Plan the entire drop on copies. A vanished member invalidates the gesture.
function splitMembers(group,keys,create){
  const selected=new Set(keys);
  if(!isGroup(group)||!selected.size||selected.size!==keys.length)return null;
  const left=group.members.filter(k=>!selected.has(k));
  if(left.length+keys.length!==group.members.length)return null;
  if(create&&(!left.length||keys.length<2))return null;
  const made=create?{id:'folder:'+crypto.randomUUID(),name:'Папка',color:0,members:keys}:null;
  return {left:simplify({...group,members:left}),made};
}

export function takeHomeMembers(pages,from,keys,page,index=-1,create=false,join=null){
  const at=pages[from.page]?.findIndex(a=>a?.id===from.id);
  const split=splitMembers(pages[from.page]?.[at],keys,create);
  if(!split||!pages[page]||index>=pages[page].length)return null;
  const {left,made}=split;
  if(join&&(create||pages[page][index]!==join||keys.includes(join)))return null;
  const next=pages.map(p=>p.slice());
  next[from.page][at]=left;
  if(!isGroup(left))next[from.page]=next[from.page].map(a=>a?.part===from.id?null:a);
  const over=next[page][index];
  if(join){
    const made=mergeTiles(over,keys);
    if(!made)return null;
    next[page][index]=made;
    return {pages:next,page,slots:[index],made};
  }
  if(!create&&isGroup(over)&&over.id!==from.id){
    next[page][index]=mergeTiles(over,keys)||over;
    return {pages:next,page,slots:[index]};
  }
  const slots=[];
  let cursor=Math.max(0,index);
  for(const key of made?[made]:keys){
    const row=next[page];
    const existing=row.indexOf(key);
    if(existing>=0){slots.push(existing);continue;}
    if(!row.includes(null)){
      let free=next.findIndex(p=>p.includes(null)&&!p.includes(key));
      if(free<0){free=next.length;next.push(Array(row.length).fill(null))}
      page=free;cursor=0;slots.length=0;
    }
    while(next[page][cursor]!==null)cursor=(cursor+1)%row.length;
    next[page][cursor]=key;slots.push(cursor);
  }
  return {pages:next,page,slots,made};
}

export function takeDrawerMembers(groups,from,keys,target,create=false,join=null){
  const split=splitMembers(groups.find(g=>g.id===from.id),keys,create);
  if(!split)return null;
  if(join&&(create||join!==target||groups.some(g=>g.id===join||g.members.includes(join))))return null;
  const left=split.left,made=join?mergeTiles(join,keys):split.made;
  if(join&&!made)return null;
  const dest=groups.find(g=>g.id===target&&target!==from.id);
  const next=groups.flatMap(g=>{
    if(g.id===from.id)return isGroup(left)?[left]:[];
    return [g===dest?mergeTiles(g,keys)||g:g];
  });
  if(made)next.push(made);
  return {groups:next,made,dest};
}

// In Home-only mode every installed app has one place. Picking an app from
// another page or folder transfers it. Only release a 2x2 footprint if its
// folder dissolved, never the unrelated occupied cells on that page.
export function updateHomeGroup(pages,page,group,added,only){
  if(!pages[page]?.some(a=>a?.id===group.id))return pages;
  const moved=new Set(added);
  return pages.map((p,n)=>{
    if(n!==page&&(!only||!moved.size))return p;
    const released=new Set();
    const row=p.map(a=>{
      if(moved.has(a))return null;
      if(!isGroup(a))return a;
      let next=a;
      if(n===page&&a.id===group.id)next=group;
      else if(only&&a.members.some(k=>moved.has(k)))
        next={...a,members:a.members.filter(k=>!moved.has(k))};
      if(next===a)return a;
      if(next.members.length<2)released.add(a.id);
      return simplify(next);
    });
    return released.size?row.map(a=>released.has(a?.part)?null:a):row;
  });
}

// Only the drawer and Home-only layouts have exclusive folder membership.
// In normal Home mode adding a shortcut must not empty another folder.
export function folderOptions(items,target,groups){
  const existing=new Set(target.members),owners=new Map();
  for(const g of groups)if(isGroup(g)&&g.id!==target.id){
    for(const key of g.members)owners.set(key,g);
  }
  return items.filter(a=>!existing.has(a.id)).map(a=>{
    const owner=owners.get(a.id);
    return owner?{...a,sourceFolder:{id:owner.id,name:owner.name||'Папка'}}:a;
  });
}
export function updateDrawerGroup(groups,target,added,order){
  const original=groups.find(g=>g.id===target.id);
  if(!original)return null;
  const moved=new Set(added);
  if(moved.size!==added.length||added.some(k=>original.members.includes(k)||!target.members.includes(k)))return null;
  const replacements=new Map();
  const next=groups.flatMap(g=>{
    if(g.id===target.id)return target.members.length>1?[target]:[];
    if(!moved.size||!g.members.some(k=>moved.has(k)))return [g];
    const members=g.members.filter(k=>!moved.has(k));
    if(members.length>1)return [{...g,members}];
    replacements.set(g.id,members[0]);
    return [];
  });
  if(!moved.size||!order.length)return {groups:next,order};
  // Keep the destination at its old rank even if the incoming item came first.
  // A dissolved source folder leaves its last shortcut in the same slot.
  if(!order.includes(target.id)){
    const anchor=order.find(k=>original.members.includes(k));
    if(anchor)replacements.set(anchor,target.id);
  }
  const leftovers=new Set(replacements.values());
  const fixed=order.flatMap(k=>{
    if(replacements.has(k))return replacements.get(k)?[replacements.get(k)]:[];
    return moved.has(k)||leftovers.has(k)?[]:[k];
  });
  return {groups:next,order:fixed};
}
