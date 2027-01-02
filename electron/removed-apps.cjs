const {registrationId}=require('./app-inventory.cjs');

// Some uninstallers hand off to a second process. Revisit pending identities
// on subsequent catalog scans; never infer removal from a missing .lnk alone.
module.exports=function removalTracker(clock=Date.now){
  const pending=new Map();
  function capture(plan,app,entries){
    const key=registrationId(plan),family=plan.kind==='package'?plan.family.toLowerCase()+'!':null;
    const ids=new Set([app.id]);
    for(const row of entries){
      if(family?row.aumid?.toLowerCase().startsWith(family):key&&row.registrationId===key)ids.add(row.id);
    }
    return {key,family,ids};
  }
  function track(record){
    if(!record||(!record.family&&!record.key&&!record.desktopFile))return;
    pending.set(record.key||record.family||record.desktopFile,{...record,expires:clock()+15*60*1000});
  }
  function collect(entries,registered){
    const removed=new Set();
    if(!pending.size)return removed;
    const live=new Set(entries.map(item=>item.id));
    for(const [key,record] of pending){
      if(clock()>record.expires){pending.delete(key);continue}
      if(record.family){
        if(entries.some(item=>item.aumid?.toLowerCase().startsWith(record.family)))continue;
      }else if(!record.desktopFile&&(!registered||registered.has(key)))continue;
      for(const id of record.ids)if(!live.has(id)){
        record.ids.delete(id);removed.add(id);
      }
      if(!record.ids.size)pending.delete(key);
    }
    return removed;
  }
  return {capture,track,collect};
};
