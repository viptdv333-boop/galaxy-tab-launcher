// In-memory list of foreground windows. Never persist titles or executable paths.
let history=[];
function visit(id){
  if(!/^\d+-\d+$/.test(id))return;
  history=[id,...history.filter(item=>item!==id)].slice(0,128);
}
function order(windows){
  const rank=new Map(history.map((id,i)=>[id,i]));
  return [...windows].sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));
}
function unique(windows){
  const seen=new Set(), dock=[];
  for(const {id,name,icon,system,group} of windows){
    if(seen.has(group))continue;
    seen.add(group);
    dock.push({id,name,icon,system});
    if(dock.length===6)break;
  }
  return dock;
}
module.exports={visit,order,unique};
