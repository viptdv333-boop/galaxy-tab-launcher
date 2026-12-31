// This process emits invalidations only, independently of opt-in history.
// A failed helper leaves the normal status and panel refresh timers in charge.
module.exports=function watchNotices(spawn,notify,now=Date.now){
  let current,timer,nextTry=0,ready=false;
  function stop(){
    clearTimeout(timer);timer=null;
    const proc=current;
    current=null;ready=false;
    proc?.stdin.end();
  }
  function start(){
    if(current||now()<nextTry)return;
    nextTry=now()+60000;
    let child;
    try{child=spawn()}catch{return;}
    current=child;
    function lost(){
      if(current!==child)return;
      nextTry=now()+60000;
      stop();
    }
    child.once('error',lost);
    child.once('close',lost);
    child.stdin.on('error',lost);
    child.stdout.on('error',lost);
    child.stdout.on('data',()=>{
      // The initial ready pulse reconciles changes since the permission check.
      if(current!==child||timer)return;
      ready=true;
      timer=setTimeout(()=>{timer=null;if(current===child)notify()},120);
    });
  }
  return {start,ready:()=>ready,stop(){stop();nextTry=0}};
};
