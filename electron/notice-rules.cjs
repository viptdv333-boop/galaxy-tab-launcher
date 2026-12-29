// Keep expiry times and sender keys only. Notification content stays with Windows.
const fs=require('node:fs');
const sourceKey=value=>require('node:crypto').createHash('sha256').update(value).digest('hex').slice(0,20);
function rules(file,onExpiry,{now=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
  let muted=new Map(),later=new Map(),timer;
  const valid=key=>typeof key==='string'&&/^[a-f0-9]{20}$/.test(key);
  const keyOf=(source,token)=>sourceKey((source||'')+'/'+token);
  try{
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    for(const [k,label] of Object.entries(data.muted||{})){
      if(valid(k)&&typeof label==='string')muted.set(k,label.slice(0,100));
    }
    for(const [k,t] of Object.entries(data.later||{})){
      if(valid(k)&&Number.isSafeInteger(t)&&t>now()&&t<=now()+7200000)later.set(k,t);
    }
  }catch{}
  function write(next,blocked){
    const data={later:Object.fromEntries(next),muted:Object.fromEntries(blocked)};
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
    }catch{return false;}
    later=next;muted=blocked;arm();return true;
  }
  function arm(){
    if(timer!==undefined)cancel(timer);
    timer=undefined;
    let due=Infinity;
    for(const t of later.values())due=Math.min(t,due);
    if(!Number.isFinite(due))return;
    timer=schedule(()=>{
      const expired=[...later].filter(([,t])=>t<=now());
      if(!expired.length){arm();return;}
      // Waking the PC or a disk error must never strand an expired notification.
      for(const [k] of expired)later.delete(k);
      if(!write(later,muted))arm();
      onExpiry();
    },Math.max(0,due-now()));
    timer?.unref?.();
  }
  arm();
  function until(source,token){
    const t=later.get(keyOf(source,token));
    return t>now()?t:0;
  }
  function snooze(source,token,minutes){
    if(![0,15,30,60,120].includes(minutes)||muted.has(source))return false;
    const next=new Map(later),k=keyOf(source,token);
    if(minutes)next.set(k,now()+minutes*60000);
    else next.delete(k);
    return write(next,muted);
  }
  function mute(source,name,off){
    if(!valid(source)||typeof off!=='boolean')return false;
    const next=new Map(muted);
    if(off)next.set(source,String(name||'Windows').slice(0,100));
    else next.delete(source);
    return write(later,next);
  }
  function counts(rows){
    return rows.flatMap(row=>{
      const source=row.appId?sourceKey(row.appId.toLowerCase()):undefined;
      if(muted.has(source))return [];
      const count=Array.isArray(row.tokens)?row.tokens.filter(t=>!until(source,t)).length:row.count;
      return count>0?[{appId:row.appId,name:row.name,count}]:[];
    });
  }
  return {until,snooze,mute,counts,detailed:()=>later.size>0,disabled:k=>muted.has(k),
    blocked:()=>[...muted].map(([source,name])=>({source,name})),stop:()=>cancel(timer)};
}
module.exports={rules,sourceKey};
