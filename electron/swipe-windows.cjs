// Walk a snapshot of Recents for consecutive swipes. Focusing B changes
// MRU order, but A -> B -> C must not bounce back to A on the next swipe.
const {windowTasks}=require('../src/recentSplits.mjs');
module.exports=function swipeWindows({list,order,desk,workspace,front,layouts,focus,group,now=Date.now}){
  let chain=null,version=0,active=null;
  function clear(){chain=null;version++}
  async function move(panel,direction,expected){
    if(!['older','newer'].includes(direction))return false;
    const ticket=version,space=workspace(),prior=active;
    // Buffer one extra gesture while a confirmed target is being raised.
    // Never replay a swipe from an unresolved origin or a different display.
    const until=prior?now()+550:Infinity;
    if(prior){
      if(!prior.target||prior.queued||prior.panel!==panel||prior.space!==space||prior.ticket!==ticket||
         prior.hidden!==(expected!==undefined)||panel.isDestroyed())return false;
      if(expected!==undefined&&expected!==prior.origin&&!prior.target.ids.includes(expected))return false;
      prior.queued=true;
      if(!await prior.done||active||version!==ticket||workspace()!==space||now()>until)return false;
    }
    let finish;
    const run=active={ticket,panel,space,hidden:expected!==undefined,done:new Promise(resolve=>{finish=resolve})};
    let completed=false;
    // Only an input from the native bottom strip may start with a hidden
    // dock, and it must still belong to the same foreground app.
    const hidden=expected!==undefined;
    const valid=(resuming=false)=>version===ticket&&space===workspace()&&!panel.isDestroyed()&&
      (resuming||(now()<=until&&(hidden?!panel.isVisible()&&panel.navCycle!==false:panel.isVisible())));
    try{
      if(!valid())return false;
      const [origin,rows,groups]=await Promise.all([front(panel),list(),layouts()]);
      if(!valid()||!Array.isArray(rows)||!Array.isArray(groups)||origin==null||!prior&&hidden&&expected!==origin)return false;
      const here=order(rows).filter(w=>desk(w.id)===space);
      const {cards,byId}=windowTasks(here,groups);
      const selected=byId.get(origin);
      // Empty string is the positively identified Home surface, never
      // an unrecognized foreground window or an unavailable native helper.
      if(origin&&!selected)return false;
      if(prior&&(!selected||selected!==prior.target.key||chain?.current!==selected||panel.navCycle===false))return false;
      if(!chain||chain.panel!==panel||chain.space!==space||chain.until<now()||chain.current!==selected){
        chain={panel,space,current:selected,keys:[...cards.keys()]};
        if(selected)chain.keys=[selected,...chain.keys.filter(k=>k!==selected)];
      }
      chain.keys=chain.keys.filter(k=>cards.has(k));
      chain.until=now()+3000;
      const i=chain.keys.indexOf(selected);
      const key=chain.keys[i+(direction==='older'?1:-1)];
      const task=cards.get(key),ids=task?.ids;
      if(!ids||!valid()||origin!==await front(panel)||!valid()||ids.some(id=>desk(id)!==space))return false;
      run.origin=origin;run.target={key,ids};
      const ok=ids.length===1?await focus(ids[0]):await group(ids,new Set(byId.keys()),task.selected,valid);
      if(!ok||!valid(true)){if(ticket===version)clear();return false}
      chain.current=key;
      chain.until=now()+3000;
      completed=true;
      return true;
    }finally{active=null;finish(completed)}
  }
  return {move,clear};
};
