// The timeline is measured in work minutes. Breaks do not consume the goal.
// Store one timestamp and an offset, not a write on every countdown tick.
const fs=require('node:fs');
const minute=60000;
const defaults={minutes:25,breaks:false,icons:true,badges:true,panel:true,allowed:[]};
const plans=new Map();
function timeline(minutes,breaks){
  const key=minutes+'/'+breaks;
  if(plans.has(key))return plans.get(key);
  const rows=[];
  let cursor=0,done=0;
  function add(phase,length){
    const start=cursor;
    cursor+=length*minute;
    rows.push({phase,start,end:cursor,work:done*minute});
    if(phase==='work')done+=length;
  }
  while(done<minutes){
    add('work',breaks?Math.min(25,minutes-done):minutes);
    if(done<minutes)add('rest',5);
  }
  plans.set(key,rows);
  return rows;
}
const validKey=k=>typeof k==='string'&&k.length>0&&k.length<=512;
function validate(p){
  if(!Number.isInteger(p?.minutes)||p.minutes<5||p.minutes>240||p.minutes%5)return false;
  if(!['breaks','icons','badges','panel'].every(k=>typeof p[k]==='boolean'))return false;
  if(!Array.isArray(p.allowed)||p.allowed.length>1000||!p.allowed.every(validKey))return false;
  return true;
}
function view(p,s,now){
  if(!s)return null;
  const elapsed=s.offset+(s.since===null?0:Math.max(0,now-s.since));
  const parts=timeline(p.minutes,p.breaks);
  const i=parts.findIndex(r=>r.end>elapsed);
  if(i<0)return null;
  const part=parts[i],paused=s.since===null;
  const left=part.end-elapsed;
  return {id:s.id,step:i,phase:part.phase,paused,left,until:paused?0:now+left,
    length:part.end-part.start,total:p.minutes*minute,
    remaining:p.minutes*minute-part.work-(part.phase==='work'?elapsed-part.start:0)};
}
function create(file,{notify=()=>{},now=Date.now,schedule=setTimeout,clear=clearTimeout}={}){
  let prefs={...defaults},session=null,timer,revision=0;
  try{
    const raw=JSON.parse(fs.readFileSync(file,'utf8'));
    if(validate(raw.prefs)){
      prefs=raw.prefs;
      const s=raw.session;
      if(validKey(s?.id)&&Number.isSafeInteger(s.offset)&&s.offset>=0&&
        (s.since===null||Number.isSafeInteger(s.since)&&s.since>=0&&s.since<=now()))session=s;
    }
  }catch{}
  function read(){
    const current=view(prefs,session,now());
    return {prefs,current,revision};
  }
  function write(p,s){
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify({prefs:p,session:s}));
      fs.renameSync(file+'.tmp',file);
    }catch{return false}
    prefs=p;session=s;revision++;return true;
  }
  function tick(){
    clear(timer);timer=null;
    const current=view(prefs,session,now()),finished=!!session&&!current;
    if(finished&&!write(prefs,null)){session=null;revision++}
    if(current&&!current.paused){
      timer=schedule(tick,current.left+5);
      timer?.unref?.();
    }
    notify(read(),finished);
  }
  function run(cmd){
    if(cmd?.op==='read')return read();
    const t=now(),cur=view(prefs,session,t);
    if(cmd?.revision!==revision||cmd?.id!==(cur?.id||null)||cmd?.step!==(cur?.step??null))return {error:'stale',...read()};
    let next=session,p=prefs;
    const bad=()=>({error:'invalid',...read()});
    switch(cmd.op){
      case 'prefs':{
        const patch=cmd.patch;
        if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).every(key=>Object.hasOwn(defaults,key)))return bad();
        p={...prefs,...patch};
        if(!validate(p)||cur&&(p.minutes!==prefs.minutes||p.breaks!==prefs.breaks))return bad();
        p.allowed=[...new Set(p.allowed)];
        break;
      }
      case 'start':
        if(cur)return bad();
        next={since:t,offset:0,id:require('node:crypto').randomUUID()};break;
      case 'pause':
        if(!cur||cur.paused)return bad();
        next={...session,since:null,offset:session.offset+Math.max(0,t-session.since)};break;
      case 'resume':
        if(!cur?.paused)return bad();
        next={...session,since:t};break;
      case 'skip':
        if(cur?.phase!=='rest')return bad();
        next={...session,offset:timeline(p.minutes,p.breaks)[cur.step].end,since:t};break;
      case 'end':
        if(!cur)return bad();
        next=null;break;
      default:return bad();
    }
    if(!write(p,next))return {error:'save',...read()};
    tick();return read();
  }
  return {run,tick,read,stop(){clear(timer)}};
}
module.exports={create,timeline,view};
