import {mergeTiles} from './folders.js';

// An overflow page belongs to its original page until the grid is enlarged.
export function fitPages(pages,size,joins=[],cols=size){
  const result=[],overflow=[],index=[];
  for(let i=0;i<pages.length;){
    const first=i,base=result.length;
    const group=[pages[i++]];
    while(i<pages.length&&joins[i]===true)group.push(pages[i++]);
    const occupied=group.flat().filter(x=>x&&!x.part);
    let part=0;
    do{
      const page=Array(size).fill(null);
      for(let j=0;j<size&&occupied.length;j++){
        const next=occupied[0];
        if(page.includes(next))break;
        if(page[j])continue;
        if(isLargeTile(next)){
          if(!paint(page,j,next,cols))continue;
          occupied.shift();
        }else page[j]=occupied.shift();
      }
      result.push(page);overflow.push(part++>0);
    }while(occupied.length);
    for(let n=first;n<i;n++)index[n]=Math.min(base+n-first,result.length-1);
  }
  return {pages:result,overflow,index};
}
export function isWidget(x){
  return typeof x?.id==='string'&&x.id.startsWith('widget:')&&Array.isArray(x.stack)&&x.stack.length>0;
}
export function expandedFolder(x){
  return x?.width===2&&x.height===2&&x.id?.startsWith('folder:')&&Array.isArray(x.members);
}
export function isLargeTile(x){return isWidget(x)||expandedFolder(x);}

// Only claim cells in the same local rectangle. Never displace an adjacent shortcut.
export function resizeFolder(cells,cols,id,to=null){
  const at=cells.findIndex(k=>k?.id===id);
  if(at<0||!Array.isArray(cells[at].members)||cols<2)return null;
  const {width,height,...group}=cells[at];
  const next=cells.map(k=>k?.id===id||k?.part===id?null:k);
  if(to===null&&expandedFolder(cells[at])){
    next[at]=group;
    return next;
  }
  if(to!==null&&!expandedFolder(cells[at]))return null;
  const candidates=to===null?[at,at-1,at-cols,at-cols-1]:[to];
  for(const anchor of candidates){
    if(!Number.isInteger(anchor)||anchor<0||anchor%cols+2>cols||anchor+cols+1>=cells.length)continue;
    if(paint(next,anchor,{...group,width:2,height:2},cols))return next;
  }
  return null;
}
function paint(cells,at,w,cols){
  if(at<0||at>=cells.length)return false;
  const width=Math.min(cols,Math.max(1,Math.min(3,w.width|0)));
  const height=Math.max(1,Math.min(2,w.height|0,Math.floor(cells.length/cols)));
  if(at%cols+width>cols)return false;
  const ids=Array.from({length:width*height},(_,i)=>at+i%width+Math.floor(i/width)*cols);
  if(ids.some(i=>i>=cells.length||cells[i]))return false;
  for(const i of ids)cells[i]=i===at?{...w,width,height}:{part:w.id};
  return true;
}
export function widgetLayout(pages,cols,item,target,at=-1){
  const next=pages.map(p=>p.map(x=>x?.id===item.id||x?.part===item.id?null:x));
  if(!item.stack.length)return {pages:next,page:target};
  if(at!==-1)return paint(next[target],at,item,cols)?{pages:next,page:target}:null;
  for(let i=0;i<=pages.length;i++){
    const page=i===pages.length?i:(target+i)%pages.length;
    if(i===pages.length)next.push(Array(pages[0].length).fill(null));
    if(next[page].some((_,j)=>paint(next[page],j,item,cols)))return {pages:next,page};
  }
  return null;
}
// A batch move is atomic. Reject duplicate icons, occupied targets and partial moves.
export function arrange(pages,selected,page,at,mode='move',cols=0){
  const next=pages.map(p=>p.slice()),items=[];
  for(const {page:n,index,key} of selected){
    const v=next[n]?.[index];
    if(!v||v.part||isWidget(v)||(v.id||v)!==key)return null;
    items.push(v);
    next[n][index]=null;
    if(expandedFolder(v))next[n]=next[n].map(k=>k?.part===v.id?null:k);
  }
  if(mode==='remove')return next;
  if(mode==='merge'){
    const target=next[page]?.[at];
    const group=mergeTiles(target,items);
    if(!group)return null;
    next[page][at]=group;
    return next;
  }
  if(mode==='folder'){
    const members=items.flatMap(x=>x.members||[x]);
    if(members.length<2||new Set(members).size!==members.length)return null;
    const first=selected[0];
    next[first.page][first.index]={id:'folder:'+crypto.randomUUID(),name:'Папка',color:0,members};
    return next;
  }
  if(page===pages.length)next.push(Array(pages[0].length).fill(null));
  const dest=next[page];
  if(!dest||dest[at]!==null)return null;
  for(const item of items){
    if(dest.includes(item))return null;
    const forward=dest.indexOf(null,at);
    const i=forward>=0?forward:dest.indexOf(null);
    if(i<0)return null;
    if(expandedFolder(item)){
      if(cols<2||!paint(dest,i,item,cols))return null;
    }else dest[i]=item;
    at=(i+1)%dest.length;
  }
  return next;
}

// Remember geometry only. Folder membership, names, stacks and installed apps
// always come from the active desktop, including changes made since rotation.
function pageGroups(pages,joins){
  const groups=[];
  pages.forEach((page,i)=>{
    if(!i||joins?.[i]!==true)groups.push({first:i,parts:[]});
    groups.at(-1).parts.push(page);
  });
  return groups;
}
export function placementHints(pages,joins,grid){
  const groups=pageGroups(pages,joins).map(({parts})=>parts.flatMap((p,part)=>
    p.flatMap((item,at)=>!item||item.part?[]:[{
      key:item.id||item,part,at,
      ...(isWidget(item)||item.members?{width:item.width||1,height:item.height||1}:{})
    }])));
  return {grid,groups};
}
export function rotatePages(pages,joins,cols,rows,hints){
  const size=cols*rows;
  if(hints?.grid!==cols+'x'+rows||!Array.isArray(hints.groups))
    return fitPages(pages,size,joins,cols);
  const result=[],overflow=[],index=[];
  const unused=new Set(hints.groups.map((_,i)=>i));
  for(const {first,parts} of pageGroups(pages,joins)){
    const items=parts.flat().filter(x=>x&&!x.part);
    const keys=new Set(items.map(x=>x.id||x));
    // Follow a page through reordering or insertion. Identical pages match in order.
    let match=-1,best=0;
    for(const i of unused){
      const group=hints.groups[i];
      if(!Array.isArray(group))continue;
      const score=group.filter(x=>keys.has(x?.key)).length;
      if(score>best){best=score;match=i;}
    }
    unused.delete(match);
    const base=result.length,output=[Array(size).fill(null)];
    const place=(page,at,item)=>{
      if(page[at]||page.includes(item))return false;
      if(isLargeTile(item))return paint(page,at,item,cols);
      page[at]=item;return true;
    };
    const pending=new Set(items.keys());
    const remaining=new Map();
    for(const i of pending){
      const k=items[i].id||items[i];
      if(!remaining.has(k))remaining.set(k,[]);
      remaining.get(k).push(i);
    }
    for(const hint of hints.groups[match]||[]){
      if(!Number.isInteger(hint?.part)||hint.part<0||hint.part>=items.length||
        !Number.isInteger(hint.at)||hint.at<0||hint.at>=size)continue;
      const i=remaining.get(hint.key)?.shift();
      if(i===undefined)continue;
      let item=items[i];
      if(isWidget(item)&&[1,2,3].includes(hint.width)&&[1,2].includes(hint.height))
        item={...item,width:hint.width,height:hint.height};
      else if(item.members){
        const {width,height,...folder}=item;
        item=hint.width===2?{...folder,width:2,height:2}:folder;
      }
      items[i]=item;
      while(output.length<=hint.part)output.push(Array(size).fill(null));
      if(place(output[hint.part],hint.at,item))pending.delete(i);
    }
    for(const i of pending){
      const item=items[i];
      if(!output.some(p=>p.some((_,j)=>place(p,j,item)))){
        const p=Array(size).fill(null);
        if(!place(p,0,item))return fitPages(pages,size,joins,cols);
        output.push(p);
      }
    }
    for(const p of output){
      if(result.length>base&&!p.some(Boolean))continue;
      overflow.push(result.length>base);result.push(p);
    }
    parts.forEach((_,n)=>index[first+n]=Math.min(base+n,result.length-1));
  }
  return {pages:result,overflow,index};
}

// A new widget must not silently push content onto another page when rotated.
export function fitsOtherGrid(before,after,joins,other,hints){
  if(after.length>before.length)return true;
  const count=pages=>rotatePages(pages,joins,other.homeCols,other.homeRows,hints).pages.length;
  return count(after)<=count(before);
}
