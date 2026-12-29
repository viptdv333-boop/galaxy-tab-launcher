// The first press opens Recents immediately. Remember the app before the
// desktop gets focus so a second press cannot select the desktop itself.
const {windowTasks}=require('../src/recentSplits.mjs');
module.exports=function previous({list,order,desk,workspace,layouts,focus,group,foreground,clear,now=Date.now}){
  let tap,version=0;
  function reset(){tap=null;version++}
  function remember(source,origin,workspace){
    reset();
    if(source)tap={source,origin,workspace,time:now()};
  }
  // The foreground watcher is polled. Sample the actual app before raising
  // Recents, but don't wait for a busy native helper beyond one short frame.
  async function open(source,origin,workspace,check,show){
    const ticket=version;
    if(check){
      const front=await Promise.race([check,new Promise(done=>setTimeout(done,32))]);
      if(ticket!==version)return;
      if(front)origin=front;
    }
    show();
    remember(source,origin,workspace);
  }
  async function returnTo(source){
    const prior=tap;
    if(!prior||source!==prior.source||now()-prior.time>750)return false;
    reset();
    const ticket=version;
    const valid=(resuming=false)=>ticket===version&&workspace()===prior.workspace&&foreground(source,resuming);
    if(!valid())return false;
    const [rows,splits]=await Promise.all([list(),layouts()]);
    if(!Array.isArray(rows)||!Array.isArray(splits)||!valid())return false;
    // Do not jump to another desktop or change assignments.
    const here=order(rows).filter(w=>desk(w.id)===prior.workspace);
    const {cards,byId}=windowTasks(here,splits);
    const origin=byId.get(prior.origin);
    const other=Array.from(cards.keys()).find(key=>key!==origin);
    const task=cards.get(other??origin);
    if(!task)return false;
    const {ids,selected}=task;
    const ok=ids.length===1?await focus(ids[0]):await group(ids,new Set(byId.keys()),selected,valid);
    if(ok&&ticket===version)clear();
    return ok;
  }
  return {remember,open,returnTo,reset};
};
