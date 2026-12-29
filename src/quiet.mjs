// Local civil time is used for weekly schedules, including those crossing midnight.
export const lengths=[0,15,30,60,120,180,240,480];
export {clockLabel} from './clock.mjs';
export function normalize(raw){
  const list=value=>Array.isArray(value)?value:[];
  const stamp=value=>Number.isSafeInteger(value)&&value>=0?value:0;
  const valid=n=>Number.isInteger(n)&&n>=0&&n<1440;
  const rules=list(raw?.rules).filter(r=>r&&typeof r.id==='string'&&valid(r.start)&&valid(r.end)&&
    typeof r.name==='string'&&Number.isInteger(r.days)&&r.days>0&&r.days<128);
  return {
    configured:raw?.configured===true,until:raw?.until===-1?-1:stamp(raw?.until),
    skip:stamp(raw?.skip),duration:lengths.includes(raw?.duration)?raw.duration:0,
    rules,allowed:list(raw?.allowed).filter(k=>typeof k==='string'&&k),
    icons:raw?.icons!==false,badges:raw?.badges!==false,panel:raw?.panel===true
  };
}
export function activity(p,now=Date.now()){
  let end=0,next=Infinity,label='';
  const current=new Date(now);
  const at=(offset,min)=>new Date(current.getFullYear(),current.getMonth(),current.getDate()+offset,Math.floor(min/60),min%60).getTime();
  const manual=p.until===-1||p.until>now;
  if(p.until>now)next=p.until;
  if(p.skip>now)next=Math.min(next,p.skip);
  for(const rule of p.rules){
    if(!rule.enabled)continue;
    for(let day=-1;day<=7;day++){
      if(!(rule.days&(1<<((current.getDay()+day+7)%7))))continue;
      const start=at(day,rule.start),stop=at(day+Number(rule.end<=rule.start),rule.end);
      if(start>now){next=Math.min(next,start);break;}
      if(stop<=now)continue;
      next=Math.min(next,stop);
      if(stop>end){end=stop;label=rule.name;}
    }
  }
  const scheduled=end>now&&p.skip<=now;
  return {active:manual||scheduled,end,next,label:!manual&&scheduled?label:'',
    expires:p.until===-1?0:Math.max(manual?p.until:0,scheduled?end:0)};
}
export function switchQuiet(p,now=Date.now()){
  const current=activity(p,now);
  return current.active?{configured:true,until:0,skip:current.end}:
    {configured:true,until:p.duration?now+p.duration*60000:-1,skip:0};
}
export function visibleDuringQuiet(state,area,item){
  if(item.critical===true)return true;
  const session=state.focus?.current,options=state.focus?.prefs;
  if(session?.phase==='work'&&!session.paused&&options?.[area]&&
     !options.allowed.includes(item.appKey)&&!options.allowed.includes(item.source))return false;
  return !state.active||!state.prefs[area]||
    state.prefs.allowed.includes(item.appKey)||state.prefs.allowed.includes(item.source);
}
