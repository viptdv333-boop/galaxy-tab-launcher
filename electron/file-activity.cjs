// A single writer is allowed across all My Files windows. No names, paths,
// arbitrary window handles or file commands pass through the notification UI.
const {randomUUID}=require('node:crypto');
function writer(handle,signal,post,stop){
  let token,step,stopping=false,timer,shown=false,last=0;
  function publish(){
    clearTimeout(timer);timer=null;last=Date.now();
    const {action,index,total,percent}=step;
    post({activity:{token,action,index,total,percent,stopping},handle});
    shown=true;
  }
  function update(status){
    step=status;
    signal({fileProgress:{...step,stopping}});
    if(!token){
      token=randomUUID();
      timer=setTimeout(publish,350);
    }else if(shown&&!timer){
      const delay=140-(Date.now()-last);
      if(delay<=0)publish();
      else timer=setTimeout(publish,delay);
    }
  }
  function cancel(key){
    if(!token||token!==key||stopping||step.index===step.total-1&&step.percent===null)return false;
    stopping=true;stop();
    signal({fileProgress:{...step,stopping}});
    if(shown)publish();
    return true;
  }
  function end(){
    if(!token)return;
    clearTimeout(timer);
    if(shown)post({activity:{ended:token},handle});
    token=step=null;shown=stopping=false;
  }
  return {update,cancel,end,stop:()=>cancel(token)};
}
function monitor(changed,focus){
  let current=null,owner=null;
  const status=()=>current;
  function clear(id){
    if(!current||id&&owner!==id)return;
    owner=current=null;changed(null);
  }
  function receive(id,data){
    if(!id||!data)return;
    if(data.ended){if(data.ended===current?.token)clear(id);return}
    const {token,action,index,total,percent,stopping}=data;
    if(!['copy','move','trash'].includes(action)||typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token)||
      !Number.isSafeInteger(total)||total<1||total>1000||!Number.isSafeInteger(index)||index<0||index>=total||
      typeof stopping!=='boolean'||percent!==null&&(action!=='copy'||!Number.isInteger(percent)||percent<0||percent>99))return;
    if(current&&(token!==current.token||id!==owner||action!==current.action||total!==current.total||index<current.index))return;
    owner=id;current={token,action,index,total,percent,stopping};
    changed(current);
  }
  async function command(token,action,send){
    if(!current||current.token!==token)return false;
    if(action==='open')return focus(owner);
    if(action!=='stop'||current.stopping||current.index===current.total-1&&current.percent===null)return false;
    send({cancelActivity:token,handle:owner.split('-')[0]});
    return true;
  }
  return {status,receive,command,clear};
}
module.exports={writer,monitor};
