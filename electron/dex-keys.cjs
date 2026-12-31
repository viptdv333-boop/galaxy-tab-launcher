// Scope registrations to Android mode. Never take over an occupied shortcut.
const fs=require('node:fs');
const bindings={
  home:['Super+Enter','Super+Shift+Enter','Ctrl+Alt+Home'],
  back:['Super+Backspace','Super+Shift+Backspace'],
  recent:['Super+Tab','Super+Shift+Tab'],
  notifications:['Super+N','Super+Shift+N'],
  quick:['Super+A','Super+Shift+A','Ctrl+Alt+PageUp'],
  search:['Super+S','Super+Shift+F'],
  shortcuts:['Super+/','Super+Shift+/']
};
module.exports=function create({file,keys,allowed,ready,run,report,now=Date.now}){
  const active=new Map();
  let enabled=true,closed=false,timer,last=0,previous='',reported='';
  try{enabled=JSON.parse(fs.readFileSync(file,'utf8')).enabled!==false}catch{}
  function status(){
    return {enabled,rows:Object.keys(bindings).map(action=>({action,key:active.get(action)?.replace('Super','Win')||null}))};
  }
  function bind(retry=0){
    clearTimeout(timer);
    if(!allowed||!enabled||closed)return;
    // Explorer normally releases Win+Tab and Win+N after the shell handoff.
    for(const [action,choices] of Object.entries(bindings)){
      if(active.has(action))continue;
      for(const key of retry<3?choices.slice(0,1):choices){
        try{
          if(!keys.register(key,()=>{
            if(closed||!enabled||active.get(action)!==key||!ready())return;
            const time=now();
            if(previous===action&&time-last<320)return;
            previous=action;last=time;
            Promise.resolve().then(()=>run(action)).catch(()=>report('DeX shortcut failed '+action));
          }))continue;
          active.set(action,key);break;
        }catch{}
      }
    }
    if(active.size<Object.keys(bindings).length&&retry<6){
      timer=setTimeout(()=>bind(retry+1),700);
      timer.unref();
    }else{
      const message='DeX keys '+status().rows.map(row=>row.action+'='+(row.key||'busy')).join(' ');
      if(reported!==message)report(message);
      reported=message;
    }
  }
  function release(){
    clearTimeout(timer);
    for(const key of active.values())keys.unregister(key);
    active.clear();previous='';reported='';
  }
  function set(value){
    if(typeof value!=='boolean'||!allowed||closed)return null;
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify({enabled:value}));
      fs.renameSync(file+'.tmp',file);
    }catch{return null}
    enabled=value;
    if(enabled)bind(6);else release();
    return status();
  }
  return {start:bind,status,set,stop(){closed=true;release()}};
};
