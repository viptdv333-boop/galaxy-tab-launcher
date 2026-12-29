// Only opaque sender ids and layout preferences are persisted. Titles, bodies
// and the actual groups are read from the live Windows notification snapshot.
export const oldAfter=3*24*60*60*1000;
export function orderPrefs(data){
  const rank={};
  for(const [id,value] of Object.entries(data?.rank||{})){
    if(/^[a-f0-9]{20}$/.test(id)&&['high','low'].includes(value))rank[id]=value;
  }
  return {order:data?.order==='priority'?'priority':'time',old:data?.old===true,fold:data?.fold!==false,rank};
}
export function arrangeNotices(items,prefs,now,scoped=false){
  const main=[],filtered=[];
  const level=n=>prefs.rank[n.source]==='high'?1:prefs.rank[n.source]==='low'?-1:0;
  for(const n of items){
    const old=prefs.old&&Number.isFinite(n.time)&&n.time>0&&now-n.time>oldAfter;
    if(!scoped&&level(n)<1&&(old||prefs.fold&&level(n)<0))filtered.push(n);
    else main.push(n);
  }
  const compare=(a,b)=>(prefs.order==='priority'&&level(b)-level(a))||b.time-a.time;
  return {main:main.sort(compare),filtered:filtered.sort(compare)};
}
