const {repeatPrefs}=require('../src/noticeRepeat.mjs');
const {sourceKey}=require('./notice-rules.cjs');

// Driven by the validated, text-free Windows count snapshot. No timer per
// notification. A replacement with the same count gets its own full interval.
module.exports=function repeater({rules,identify,now=Date.now}){
  let config=repeatPrefs(),allowed=new Set(),hidden=new Set(),due=new Map(),paused=false;
  function set(value){
    const next=repeatPrefs(value);
    if(config.interval!==next.interval)due.clear();
    config=next;
    paused=value?.paused===true;
    hidden=new Set(Array.isArray(value?.hidden)?value.hidden:[]);
    allowed=new Set(next.enabled?next.selected:[]);
    for(const key of due.keys())if(!allowed.has(key))due.delete(key);
  }
  const enabled=()=>allowed.size>0;
  function scan(rows,silent=false){
    const time=now(),next=new Map(),ready=[];
    for(const row of rows){
      if(!row.appId||!Array.isArray(row.tokens))continue;
      const source=sourceKey(row.appId.toLowerCase());
      if(!allowed.has(source)||rules.disabled(source))continue;
      const {appKey,name}=identify(row);
      if(hidden.has(appKey))continue;
      const live=row.tokens.filter(token=>typeof token==='string'&&/^\d+\.\d+$/.test(token)&&!rules.until(source,token));
      if(!live.length)continue;
      const old=due.get(source);
      const same=old&&live.some(t=>old.tokens.has(t));
      let when=same?old.when:time+config.interval*60000;
      if(time>=when){
        when=time+config.interval*60000;
        if(!silent&&!paused)ready.push({source,name:String(name||'Windows').slice(0,90),count:live.length});
      }
      next.set(source,{when,tokens:new Set(live)});
    }
    due=next;
    if(!ready.length)return null;
    return {items:ready,sound:config.sound};
  }
  return {enabled,set,scan,clear:()=>due.clear()};
};
