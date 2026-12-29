const fs=require('node:fs');
const defaults={enabled:false,mode:'custom',start:1200,end:420,point:null};
const minute=n=>Number.isInteger(n)&&n>=0&&n<1440;
const theme=t=>t==='light'||t==='dark';
function coarse(p){
  if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)return null;
  return {lat:Math.round(p.lat*10)/10,lon:Math.round(p.lon*10)/10};
}
function validate(v){
  if(!v||typeof v.enabled!=='boolean'||!['custom','sun'].includes(v.mode)||
      !minute(v.start)||!minute(v.end)||v.start===v.end)return null;
  const point=v.enabled&&v.mode==='sun'?coarse(v.point):null;
  if(v.enabled&&v.mode==='sun'&&!point)return null;
  return {enabled:v.enabled,mode:v.mode,start:v.start,end:v.end,point};
}
function civil(now,offset,minutes){
  return new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset,0,minutes);
}
function period(p,now){
  const events=[];
  const add=(date,mode)=>{if(date&&Number.isFinite(+date))events.push({at:+date,mode})};
  let polar=null,rise=null,set=null;
  if(p.mode==='custom'){
    for(const day of [-1,0,1]){
      add(civil(now,day,p.start),'dark');add(civil(now,day,p.end),'light');
    }
  }else{
    const {lat,lon}=p.point;
    for(const day of [-2,-1,0,1,2]){
      const date=civil(now,day,720);
      const t=require('suncalc').getTimes(date,lat,lon,0,-date.getTimezoneOffset());
      add(t.sunrise,'light');add(t.sunset,'dark');
      if(day===0){
        polar=t.alwaysDown?'dark':t.alwaysUp?'light':null;
        rise=t.sunrise?.getTime()??null;set=t.sunset?.getTime()??null;
      }
    }
  }
  events.sort((a,b)=>a.at-b.at);
  const previous=events.filter(e=>e.at<=+now).at(-1);
  const next=events.find(e=>e.at>+now);
  const mode=polar||previous?.mode||(next?.mode==='light'?'dark':'light');
  return {mode,next:next?.at||+civil(now,1,0),rise,set,polar};
}
function create(file,{apply,now=()=>new Date(),locate,alarm=setTimeout,clear=clearTimeout}){
  let prefs=defaults,override=null,applied='',timer,started=false,fail=false;
  try{
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    const valid=validate(saved);
    if(valid)prefs=valid;
    if(prefs.enabled&&theme(saved.override?.value)&&Number.isSafeInteger(saved.override.until))override=saved.override;
  }catch{}
  const persist=(p,o)=>{
    fs.writeFileSync(file+'.tmp',JSON.stringify({...p,override:o}));
    fs.renameSync(file+'.tmp',file);
  };
  function read(){
    const date=now(),span=prefs.enabled?period(prefs,date):null;
    return {...prefs,span,override:override?.until>+date?override:null,fail};
  }
  function tick(){
    clear(timer);
    if(!started||!prefs.enabled)return;
    const date=now(),span=period(prefs,date);
    if(override&&(+date>=override.until||override.until!==span.next)){
      override=null;
      try{persist(prefs,null)}catch{}
    }
    const value=override?.value||span.mode;
    // One alarm for all launcher windows. Re-check the local clock after clock/zone changes.
    timer=alarm(tick,Math.max(50,Math.min(60000,span.next-date)));
    timer?.unref?.();
    if(value===applied)return;
    applied=value;
    Promise.resolve(apply(value)).then(ok=>{if(applied===value)fail=!ok},()=>{if(applied===value)fail=true});
  }
  function manual(value){
    if(!prefs.enabled||!theme(value))return;
    const span=period(prefs,now());
    override=value===span.mode?null:{value,until:span.next};
    applied=value;fail=false;
    try{persist(prefs,override)}catch{}
    tick();
  }
  async function change(patch){
    if(patch===undefined)return read();
    if(patch==='locate'){
      const point=coarse(await locate());
      return point?{point,span:period({mode:'sun',point},now())}:null;
    }
    const next=validate(patch);
    if(!next)return null;
    try{persist(next,null)}catch{return null}
    prefs=next;override=null;applied='';fail=false;
    tick();
    return read();
  }
  return {manual,change,read,start(){started=true;tick()},tick,stop(){started=false;clear(timer)}};
}
module.exports={create,period,coarse};
