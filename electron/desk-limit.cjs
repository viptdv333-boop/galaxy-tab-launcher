// Keep windows of a single application together. Use the launcher's app mapping,
// then the package or executable. Never treat unrelated unknown windows as a group.
const {splitIndex}=require('../src/recentSplits.mjs');
function plan(rows,key,layouts=[]){
  const apps=new Set(),show=[],park=[];
  const groups=splitIndex(rows,layouts),identities=new Map(),seen=new Set();
  for(const w of rows){
    const file=w.file?.toLowerCase();
    const app=key(w)||w.appId?.toLowerCase()||
      (file&&!file.endsWith('\\applicationframehost.exe')?file:w.id);
    identities.set(w.id,app);
  }
  // A split is one task in Recents. Rank it by its most recent pane, but
  // count each distinct application against the desktop's five slots.
  const keep=new Set();
  for(const {id} of rows){
    if(seen.has(id))continue;
    const group=groups.get(id);
    const ids=group?.ids||[id];
    const extra=new Set();
    for(const pane of ids){
      seen.add(pane);
      const app=identities.get(pane);
      if(!apps.has(app))extra.add(app);
    }
    if(apps.size+extra.size>5)continue;
    for(const app of extra)apps.add(app);
    for(const pane of ids)keep.add(pane);
    // Keep split panes adjacent in Z order. An edge preview goes behind
    // its expanded sibling unless the user explicitly selected that pane.
    const cut=ids.length===2&&group.cuts[0];
    const front=show.length&&cut===100?ids[1]:show.length&&cut===900?ids[0]:id;
    show.push(front,...ids.filter(pane=>pane!==front));
  }
  for(const w of rows){
    if(!keep.has(w.id)&&!w.minimized)park.push(w.id);
  }
  return {show,park};
}
module.exports=plan;
