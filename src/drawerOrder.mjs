export function sortDrawer(items,style){
  if(style.alpha)return [...items].sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));
  if(!style.order.length)return items;
  const ranks=new Map(style.order.map((id,i)=>[id,i]));
  const rank=item=>ranks.get(item.id)??item.members?.reduce((v,k)=>Math.min(v,ranks.get(k)??Infinity),Infinity)??Infinity;
  return [...items].sort((a,b)=>rank(a)-rank(b));
}
// Reorder the visible subset without dropping the positions of hidden or temporarily
// unavailable apps. Insertions target the gap before or after another icon.
export function reorderDrawer(saved,items,sources,to,after){
  const ids=items.map(a=>a.id);
  if(!ids.includes(to)||sources.includes(to)||!sources.length||sources.some(k=>!ids.includes(k)))return null;
  const selected=new Set(sources);
  const next=ids.filter(k=>!selected.has(k));
  next.splice(next.indexOf(to)+Number(after),0,...ids.filter(k=>selected.has(k)));
  if(next.every((k,i)=>k===ids[i]))return null;
  const present=new Set(ids);
  let i=0;
  const order=saved.map(k=>present.has(k)?next[i++]:k);
  return order.concat(next.slice(i));
}
