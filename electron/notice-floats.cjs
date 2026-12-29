const {sourceKey}=require('./notice-rules.cjs');
const {floatPrefs}=require('../src/noticeRepeat.mjs');

// Subscribe only to new, registered Windows notifications. A dismissed icon
// stays dismissed until another token arrives, even if the sender retains
// older entries in the Windows Action Center.
module.exports=function({lookup,rules,display,open,available}){
  let allowed=new Set(),hidden=new Set(),baseline=false,previous=new Map();
  let visible=new Map(),epoch=0,serial=0,busy=false;
  const enabled=()=>allowed.size>0;
  function publish(){
    const cards=[...visible.values()].sort((a,b)=>b.order-a.order);
    display(cards.map(({app,order,tokens})=>({id:order,name:app.name,icon:app.icon,appKey:app.appKey,count:tokens.length})));
  }
  function clear(){
    epoch++;baseline=false;previous.clear();
    if(visible.size){visible.clear();publish()}
  }
  function set(value){
    const config=floatPrefs(value?.floating);
    hidden=new Set(Array.isArray(value?.hidden)?value.hidden:[]);
    const next=new Set(config.enabled&&!value?.paused?config.selected:[]);
    for(const source of next)if(hidden.has(lookup(source)?.appKey))next.delete(source);
    if(next.size===allowed.size&&[...next].every(s=>allowed.has(s)))return;
    epoch++;
    for(const s of visible.keys())if(!next.has(s))visible.delete(s);
    for(const s of previous.keys())if(!next.has(s))previous.delete(s);
    allowed=next;
    if(!enabled())clear();
    publish();
  }
  // Avoid launching a focus probe every time unrelated badges change.
  // Check before a new icon is shown and while there are still icons up.
  function needsFocus(rows){
    if(visible.size)return true;
    if(!baseline)return false;
    return rows.some(row=>{
      if(!row.appId||!Array.isArray(row.tokens))return false;
      const seen=previous.get(sourceKey(row.appId.toLowerCase()));
      return seen&&row.tokens.some(t=>!seen.has(t));
    });
  }
  function scan(rows,silent=false){
    const next=new Map(),was=visible;
    visible=new Map();
    for(const row of rows){
      if(!row.appId||!Array.isArray(row.tokens))continue;
      const source=sourceKey(row.appId.toLowerCase());
      if(!allowed.has(source))continue;
      const tokens=row.tokens.filter(t=>typeof t==='string'&&/^\d+\.\d+$/.test(t));
      next.set(source,new Set(tokens));
      const app=lookup(source);
      if(!app||hidden.has(app.appKey)||rules.disabled(source)||silent)continue;
      const live=tokens.filter(t=>!rules.until(source,t));
      if(!live.length)continue;
      const old=was.get(source),known=previous.get(source);
      if(baseline&&known&&live.some(t=>!known.has(t)))visible.set(source,{app,order:++serial,tokens:live});
      else if(old&&old.app.appKey===app.appKey&&old.tokens.some(t=>live.includes(t)))
        visible.set(source,{app,order:old.order,tokens:live});
    }
    // An empty sender list is also a valid baseline for future arrivals.
    for(const id of allowed)if(!next.has(id))next.set(id,new Set());
    previous=next;baseline=true;
    if(was.size!==visible.size||[...visible].some(([s,n])=>n.order!==was.get(s)?.order||n.tokens.length!==was.get(s)?.tokens.length))publish();
  }
  async function action(id,kind){
    const entry=[...visible].find(([,item])=>item.order===id);
    if(!entry||!['remove','open'].includes(kind))return false;
    const [source,item]=entry;
    if(kind==='remove'){visible.delete(source);publish();return true}
    if(busy)return false;
    busy=true;
    const rev=epoch;
    try{
      if(!await available()||rev!==epoch||visible.get(source)?.order!==id||
         !allowed.has(source)||hidden.has(item.app.appKey)||lookup(source)?.appKey!==item.app.appKey||
         rules.disabled(source)||!item.tokens.some(t=>!rules.until(source,t)))return false;
      const ok=await open(item.app.appKey);
      if(ok&&visible.get(source)?.order===id){visible.delete(source);publish()}
      return ok;
    }finally{busy=false}
  }
  return {enabled,set,scan,clear,action,needsFocus};
};
