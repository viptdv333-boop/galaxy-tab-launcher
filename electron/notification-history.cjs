// Opt-in history. Only the encrypted snapshot exists on disk, and its
// existence is the opt-in bit. No toast launch arguments or images are saved.
const fs=require('node:fs/promises');
const {sourceKey}=require('./notice-rules.cjs');
const day=86400000,capacity=500;
const key=r=>r.id+'.'+r.time;
const clip=(s,n)=>typeof s==='string'?s.slice(0,n):'';
function normalize(item){
  const {id,time}=item||{};
  if(!Number.isSafeInteger(id)||id<0||!Number.isSafeInteger(time))return null;
  return {id,time,appId:clip(item.appId,512),name:clip(item.name,150),
    title:clip(item.title,201),body:clip(item.body,1201),
    dismissed:Number.isSafeInteger(item.dismissed)?item.dismissed:0};
}
const source=row=>row.appId?sourceKey(row.appId.toLowerCase()):undefined;
module.exports=function archive({file,secure,rules,control,watch,now=Date.now}){
  let state=null,queue=Promise.resolve(),timer,stopWatch,broken=false,closed=false;
  const run=fn=>{
    const result=queue.then(fn);
    queue=result.catch(()=>{});
    return result;
  };
  const fresh=(r,since,stamp)=>r&&r.time>=since&&r.time>stamp-day&&r.time<=stamp;
  const allowed=row=>!rules.disabled(source(row));
  function arm(){
    clearTimeout(timer);
    if(!state?.rows.length||closed)return;
    const expires=state.rows.at(-1).time+day;
    timer=setTimeout(()=>run(()=>prune()).catch(()=>{}),Math.max(500,expires-now()+1));
    timer.unref?.();
  }
  async function commit(next){
    const blob=await secure.encryptStringAsync(JSON.stringify(next));
    const temp=file+'.tmp';
    try{
      await fs.writeFile(temp,blob);
      await fs.rename(temp,file);
    }catch(e){await fs.unlink(temp).catch(()=>{});throw e;}
    state=next;arm();
  }
  async function prune(){
    if(!state)return;
    const stamp=now();
    const rows=state.rows.filter(r=>fresh(r,state.since,stamp));
    if(rows.length!==state.rows.length){
      try{await commit({...state,rows})}catch(e){
        clearTimeout(timer);
        timer=setTimeout(()=>run(prune).catch(()=>{}),60000);
        timer.unref?.();throw e;
      }
    }else arm();
  }
  function listen(){
    if(!closed&&!stopWatch&&watch)stopWatch=watch();
  }
  const start=()=>run(async()=>{
    await fs.unlink(file+'.tmp').catch(()=>{});
    let bytes;
    try{bytes=await fs.readFile(file)}catch(e){broken=e.code!=='ENOENT';return;}
    try{
      const {result,shouldReEncrypt}=await secure.decryptStringAsync(bytes);
      const data=JSON.parse(result);
      if(!Number.isSafeInteger(data.since)||!Array.isArray(data.rows))throw Error();
      const stamp=now();
      const rows=data.rows.map(normalize).filter(r=>fresh(r,data.since,stamp)).sort((a,b)=>b.time-a.time).slice(0,capacity);
      const next={since:data.since,rows};
      if(shouldReEncrypt||rows.length!==data.rows.length)await commit(next);
      else{state=next;arm()}
      listen();
    }catch{broken=true;}
  });
  const merge=async(items,live,removed)=>{
    if(!state)return;
    const stamp=now(),since=state.since;
    const map=new Map(state.rows.filter(r=>fresh(r,since,stamp)).map(r=>[key(r),r]));
    for(const item of items){
      const row=normalize(item);
      if(!fresh(row,since,stamp)||!allowed(row))continue;
      const prior=map.get(key(row));
      row.dismissed=prior?.dismissed||0;
      map.set(key(row),row);
    }
    if(live||removed)for(const [token,r] of map){
      if(!r.dismissed&&((live&&!live.has(token))||removed?.has(token)))map.set(token,{...r,dismissed:stamp});
    }
    const rows=[...map.values()].sort((a,b)=>b.time-a.time).slice(0,capacity);
    if(JSON.stringify(rows)!==JSON.stringify(state.rows))await commit({since,rows});
  };
  function observe(items){
    if(state&&Array.isArray(items))run(()=>merge(items)).catch(()=>{});
  }
  function dismissed(tokens){
    if(state)run(()=>merge([],null,new Set(tokens))).catch(()=>{});
  }
  function sync(counts){
    // Detailed badge reads already return IDs. Request text only for new arrivals.
    if(!state||!Array.isArray(counts)||counts.some(n=>!Array.isArray(n.tokens)))return;
    const stamp=now();
    run(async()=>{
      if(!state)return;
      const live=new Set(counts.flatMap(n=>n.tokens));
      const seen=new Set(state.rows.map(key));
      const incoming=counts.some(n=>allowed(n)&&n.tokens.some(t=>!seen.has(t)&&fresh({time:Number(t.split('.')[1])},state.since,stamp)));
      let items=[];
      if(incoming){
        const data=await control('Notifications.exe','read');
        if(data?.status==='ok'&&Array.isArray(data.items))items=data.items;
        for(const row of items)live.add(key(row));
      }
      await merge(items,live);
    }).catch(()=>{});
  }
  const request=(action,token)=>run(async()=>{
    if(action==='disable'){
      await fs.unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e});
      state=null;broken=false;clearTimeout(timer);stopWatch?.();stopWatch=null;
    }
    if(broken)return {status:'locked'};
    if(action==='enable'&&!state){
      const status=await control('Notifications.exe','counts');
      if(status?.status!=='ok')return {status:status?.status==='denied'?'denied':'error'};
      await commit({since:now(),rows:[]});listen();
    }
    if(action==='clear'&&state)await commit({since:now()+1,rows:[]});
    await prune();
    const rows=(state?.rows||[]).filter(allowed);
    if(action==='resolve')return rows.find(r=>key(r)===token)||null;
    return {status:'ok',enabled:!!state,rows};
  });
  return {start,request,sync,observe,dismissed,enabled:()=>!!state,
    stop(){closed=true;stopWatch?.();clearTimeout(timer)}};
};
