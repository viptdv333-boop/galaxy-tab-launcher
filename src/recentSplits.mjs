import {validPortion} from './appPairs.mjs';

const windowId=id=>typeof id==='string'&&/^\d+-\d+$/.test(id);
function valid(layout){
  const {axis,shape,cuts,ids}=layout||{};
  if(!Array.isArray(ids)||!ids.every(windowId)||new Set(ids).size!==ids.length||
    !['x','y'].includes(axis)||!Array.isArray(cuts))return false;
  if(ids.length===2)return shape==='row'&&cuts.length===1&&validPortion(cuts[0]);
  return ids.length===3&&['first','last','row'].includes(shape)&&cuts.length===2&&
    cuts.every(c=>Number.isInteger(c)&&c>=100&&c<=900)&&(shape!=='row'||cuts[1]-cuts[0]>=100);
}
// Keep the inventory flat for per-window actions and the active app list.
export function splitIndex(rows,layouts){
  const byId=new Map(rows.map(w=>[w.id,w])),index=new Map();
  for(const layout of Array.isArray(layouts)?layouts:[]){
    if(!valid(layout))continue;
    const {ids}=layout,desk=byId.get(ids[0])?.desk;
    if(ids.some(id=>!byId.has(id)||byId.get(id).desk!==desk||index.has(id)))continue;
    for(const id of ids)index.set(id,layout);
  }
  return index;
}
// Recents, double-tap and horizontal navigation all treat one live split
// as one task. Input is already ordered by use and scoped to one desktop.
export function windowTasks(rows,layouts){
  const splits=splitIndex(rows,layouts),cards=new Map(),byId=new Map();
  for(const {id} of rows){
    const layout=splits.get(id),ids=layout?.ids||[id],key=ids.join(':');
    byId.set(id,key);
    if(cards.has(key))continue;
    // The 10% sliver is a preview; only the expanded pane accepts input.
    const edge=ids.length===2&&[100,900].includes(layout.cuts[0]);
    cards.set(key,{ids,selected:edge?ids[layout.cuts[0]===100?1:0]:id});
  }
  return {cards,byId};
}
export function recentCards(rows){
  const byId=new Map(rows.map(w=>[w.id,w])),seen=new Set(),cards=[];
  for(const w of rows){
    if(seen.has(w.id))continue;
    const ids=w.split?.ids;
    if(ids?.every(id=>byId.has(id)&&!seen.has(id))){
      ids.forEach(id=>seen.add(id));cards.push(ids.map(id=>byId.get(id)));
    }else{seen.add(w.id);cards.push([w]);}
  }
  return cards;
}
export function panes({axis,shape,cuts}){
  const [a,b]=cuts.map(n=>n/10);
  const box=(x,y,w,h)=>{
    if(axis==='y')[x,y,w,h]=[y,x,h,w];
    return {left:x+'%',top:y+'%',width:w+'%',height:h+'%'};
  };
  if(b==null)return [box(0,0,a,100),box(a,0,100-a,100)];
  if(shape==='row')return [box(0,0,a,100),box(a,0,b-a,100),box(b,0,100-b,100)];
  if(shape==='last')return [box(a,0,100-a,100),box(0,0,a,b),box(0,b,a,100-b)];
  return [box(0,0,a,100),box(a,0,100-a,b),box(a,b,100-a,100-b)];
}

export async function resumeSplit(ids,{focusIds,desk,read,raise,selected,valid=()=>true}){
  if(!Array.isArray(ids)||![2,3].includes(ids.length)||!ids.every(id=>windowId(id)&&focusIds.has(id)))return false;
  if(selected!=null&&!ids.includes(selected))return false;
  const owner=desk(ids[0]);
  const match=(resuming=false)=>valid(resuming)&&ids.every(id=>desk(id)===owner&&focusIds.has(id));
  if(!match())return false;
  const layout=splitIndex(ids.map(id=>({id})),await read('splits')).get(ids[0]);
  if(!layout||layout.ids.join(':')!==ids.join(':')||!match())return false;
  // SW_RESTORE may already have activated a minimized pane and hidden the
  // dock. From here on, check cancellation and ownership, not launcher focus.
  if(!await read('layout:resume:'+ids.join(':'))||!match(true))return false;
  // Native resume validates the physical slot order. Only change Z order after
  // that check, so selecting a search result never rearranges its group.
  if(selected!=null)return raise([selected,...ids.filter(id=>id!==selected)]);
  return raise(ids.length===2&&layout.cuts[0]===100?[ids[1],ids[0]]:ids);
}
