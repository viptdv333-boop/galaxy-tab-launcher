const hour=3600000;
const valid=p=>Number.isFinite(p)&&p>=0&&p<=102;
const clamp=p=>Math.min(100,Math.max(0,p));
export function energyTrace(report,hours,now=Date.now()){
  const start=now-hours*hour;
  const segments=[],points=[],seen=new Set();
  let awake=0,standby=0,unplugged=0;
  const drains=(report?.drains||[]).map(d=>({time:Date.parse(d.time),level:d.level})).filter(d=>valid(d.level)).sort((a,b)=>a.time-b.time);
  const rows=(report?.recent||[]).map(r=>({...r,time:Date.parse(r.time)})).filter(r=>Number.isFinite(r.time)).sort((a,b)=>a.time-b.time);
  const add=(time,level,ac)=>{
    if(time>=start&&time<=now&&valid(level)&&!seen.has(time)){
      seen.add(time);points.push({time,level:clamp(level),ac});
    }
  };
  for(let i=0;i<rows.length;i++){
    const r=rows[i],t=r.time;
    if(t>now)break;
    add(t,r.level,r.ac);
    const end=Math.min(now,t+r.duration,rows[i+1]?.time??now);
    if(!Number.isFinite(end)||end<=start||end<=t)continue;
    const length=end-Math.max(start,t);
    if(r.kind==='Active')awake+=length;
    if(r.kind==='ConnectedStandby')standby+=length;
    if(!r.ac&&['Active','ConnectedStandby'].includes(r.kind))unplugged+=length;
    if(!['Active','ConnectedStandby'].includes(r.kind)||!valid(r.level)||!valid(r.endLevel))continue;
    const part=[{time:t,level:clamp(r.level)}];
    if(!r.ac)for(const d of drains)if(d.time>t&&d.time<end){
      part.push({time:d.time,level:clamp(d.level)});add(d.time,d.level,false);
    }
    part.push({time:end,level:clamp(r.endLevel)});
    add(end,r.endLevel,r.ac);
    segments.push({ac:r.ac,part});
  }
  points.sort((a,b)=>a.time-b.time);
  return {start,now,points,segments,awake,standby,unplugged};
}
export function duration(seconds){
  if(!Number.isFinite(seconds))return 'Недоступно';
  if(seconds===0)return 'Никогда';
  const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
  return [h&&h+' ч',m&&m+' мин',s&&s+' с'].filter(Boolean).join(' ');
}
