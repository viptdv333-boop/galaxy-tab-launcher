const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const {period,coarse}=require('./theme-clock.cjs');
const defaults={enabled:false,adaptive:false,strength:45,enhanced:false,mode:'always',start:1200,end:420,point:null};
function parse(source){
  const p=Object.fromEntries(Object.keys(defaults).map(k=>[k,source?.[k]]));
  const minute=v=>Number.isInteger(v)&&v>=0&&v<1440;
  if(!['enabled','adaptive','enhanced'].every(k=>typeof p[k]==='boolean')||
    !Number.isInteger(p.strength)||p.strength<0||p.strength>100||
    !['custom','sun','always'].includes(p.mode)||!minute(p.start)||!minute(p.end)||p.start===p.end)return null;
  p.point=p.mode==='sun'?coarse(p.point):null;
  return p.mode==='sun'&&!p.point?null:p;
}
function adaptiveLevel(t){
  const x=t.getHours()*60+t.getMinutes();
  // Gradual morning/evening transitions in local civil time.
  const steps=[[0,76],[330,76],[510,22],[720,10],[960,14],[1140,40],[1320,68],[1440,76]];
  const k=steps.findIndex(([min])=>min>x);
  const [a,lo]=steps[k-1],[b,hi]=steps[k];
  return Math.round(lo+(hi-lo)*(x-a)/(b-a));
}
function evaluate(p,override,t){
  const span=p.adaptive||p.mode==='always'?null:period(p,t);
  const manual=span&&override?.until===span.next&&override.until>+t?override:null;
  const active=p.enabled&&(manual?.value??(!span||span.mode==='dark'));
  const level=p.adaptive?adaptiveLevel(t):p.strength;
  return {active,level,manual,span,code:active?2*level+Number(p.enhanced):0};
}
function native(lost){
  let session=null;
  function finish(s,result){
    if(!s.pending)return;
    const cb=s.pending;s.pending=null;clearTimeout(s.timer);cb(result);
  }
  function end(s){
    if(session===s)session=null;
    s.child.stdin.end();
  }
  function begin(){
    const child=spawn(path.join(__dirname,'../native/Comfort.exe'),[],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    const s=session={child};
    child.stdin.on('error',()=>finish(s,'error'));
    require('node:readline').createInterface({input:child.stdout}).on('line',value=>finish(s,value));
    child.on('error',()=>finish(s,'error'));
    child.on('close',()=>{
      if(s.pending)finish(s,'error');
      else if(session===s)lost();
      if(session===s)session=null;
    });
    return s;
  }
  function apply(code){
    if(!session&&!code)return Promise.resolve('ok');
    const s=session||begin();
    return new Promise(done=>{
      s.pending=result=>{
        if(!code||result!=='ok')end(s);
        done(result);
      };
      s.timer=setTimeout(()=>finish(s,'error'),3600);
      s.child.stdin.write(code+'\n');
    });
  }
  return {apply,stop(){if(session)end(session)}};
}
function create(file,{now=()=>new Date(),driver=native,notify=()=>{},alarm=setTimeout,clear=clearTimeout}={}){
  let prefs=defaults,override=null,timer,started=false,applied=0,failure='',queue=Promise.resolve();
  try{
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    prefs=parse(saved)||defaults;
    if(typeof saved.override?.value==='boolean'&&Number.isSafeInteger(saved.override.until))override=saved.override;
  }catch{}
  const view=()=>{
    const {span,manual,level,active}=evaluate(prefs,override,now());
    return {...prefs,span,manual,level,active:active&&!failure,error:failure};
  };
  const status=()=>{const v=view();return {active:v.active,manual:v.manual,enabled:v.enabled,error:v.error}};
  const effect=driver(()=>{applied=0;failure='lost';notify(status())});
  const save=(p,o)=>{
    fs.writeFileSync(file+'.tmp',JSON.stringify({...p,override:o}));
    fs.renameSync(file+'.tmp',file);
  };
  async function update(change){
    if(!started)return null;
    const time=now(),before=evaluate(prefs,override,time);
    let next=prefs,adjust=before.manual;
    if(change==='toggle'){
      if(before.span&&prefs.enabled&&!failure)adjust=before.manual?null:{until:before.span.next,value:!before.active};
      else{
        next={...prefs,enabled:failure?true:!prefs.enabled};
        adjust=before.span&&next.enabled&&before.span.mode!=='dark'?{until:before.span.next,value:true}:null;
      }
    }else if(change!==undefined){
      next=parse(change);
      if(!next)return null;
      adjust=null;
    }
    const {span,code}=evaluate(next,adjust,time);
    if(change!==undefined||adjust!==override){
      try{save(next,adjust)}catch{return null}
    }
    prefs=next;override=adjust;
    clear(timer);
    if(next.enabled&&(next.adaptive||span)){
      const wait=span?Math.min(60000,span.next-time):60020-(+time%60000);
      timer=alarm(tick,Math.max(80,wait));timer?.unref?.();
    }
    // Only a deliberate user request can reclaim a transform taken by another app.
    if((code!==applied||failure)&&(change!==undefined||!failure)){
      const result=await effect.apply(code).catch(()=>'error');
      failure=result==='ok'?'':result;
      applied=failure?0:code;
    }
    if(change!==undefined||before.manual!==adjust||span||next.adaptive||failure)notify(status());
    return view();
  }
  function change(patch){
    if(patch===undefined)return Promise.resolve(view());
    return enqueue(patch);
  }
  function enqueue(patch){queue=queue.then(()=>update(patch)).catch(()=>null);return queue}
  function tick(){return enqueue(undefined)}
  return {change,tick,status,start(){started=true;return tick()},stop(){started=false;clear(timer);effect.stop()}};
}
module.exports={create,parse,defaults,evaluate,native};
