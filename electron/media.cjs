const {spawn}=require('node:child_process');
const path=require('node:path');
const readline=require('node:readline');
// A short-lived helper owns the media session objects. All commands are
// scoped to a token shown in this particular window and checked again by Windows.
function worker(){
  let child,idle,answer;
  function stop(){
    clearTimeout(idle);
    const current=child;child=null;
    if(current)current.stdin.end();
    answer?.(null);
  }
  function run(command){
    return new Promise(resolve=>{
      clearTimeout(idle);
      if(!child){
        const p=child=spawn(path.join(__dirname,'../native/MediaPanel.exe'),[],{stdio:['pipe','pipe','ignore'],windowsHide:true});
        const done=()=>{if(p===child)stop()};
        p.on('error',done);p.on('exit',done);p.stdin.on('error',done);
        readline.createInterface({input:p.stdout}).on('line',line=>{
          if(p!==child||!answer)return;
          try{answer(JSON.parse(line))}catch{answer(null)}
        });
      }
      const t=setTimeout(()=>{const p=child;stop();p?.kill()},6500);
      answer=data=>{
        answer=null;clearTimeout(t);
        if(child)idle=setTimeout(stop,5200);
        resolve(data);
      };
      child.stdin.write(command+'\n');
    });
  }
  return {run,stop};
}
module.exports=function media(backend=worker()){
  const offered=new WeakMap();
  let active;
  async function request(win,action,token,value){
    if(typeof action!=='string'||!win)return null;
    const last=offered.get(win);
    let command=action;
    if(action!=='read'){
      if(!last||typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))return null;
      if(action==='output'){
        if(!last.canSwitch||!last.outputs?.some(d=>d.token===token&&!d.selected))return null;
      }else{
        const player=last.sessions?.find(s=>s.token===token);
        if(!player||!['play','pause','toggle','next','previous','seek','shuffle','repeat'].includes(action)||!player[action])return null;
        if(action==='shuffle'&&![0,1].includes(value))return null;
        if(action==='repeat'&&![0,1,2].includes(value))return null;
        if(action==='seek'&&(!Number.isInteger(value)||value<0||value<player.min||value>player.max))return null;
      }
      command+=' '+token+(['seek','shuffle','repeat'].includes(action)?' '+value:'');
    }
    if(active){
      if(action!=='read'&&active.command!=='read')return null;
      const pending=active;
      await pending.job;
      if(action!=='read')return request(win,action,token,value);
      if(pending.data)offered.set(win,pending.data);
      else offered.delete(win);
      return pending.data;
    }
    const slot={command};
    active=slot;
    slot.job=backend.run(command).catch(()=>null).then(data=>{
      slot.data=data;
      if(data)offered.set(win,data);
      else offered.delete(win);
      return data;
    }).finally(()=>{active=null});
    return slot.job;
  }
  return {request,stop:backend.stop};
};

module.exports.worker=worker;
