// Keep the rollback timer outside Electron. Closing the pipe is a rejection.
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');
module.exports=function createDisplays(ended=()=>{},launch=spawn){
  let active;
  function request(action,data){
    if(action==='cancel'||action==='keep'){
      if(!active||data!==active.id)return {error:'expired'};
      if(!active.done){
        active.done=true;
        active.proc.stdin.end(action+'\n');
      }
      return active.result;
    }
    if(active)return {error:'busy'};
    if(!['read','test','preview'].includes(action))return {error:'invalid'};
    let args=['--'+action];
    if(action!=='read'){
      if(!data||typeof data.tag!=='string'||!/^[A-F0-9]{64}$/.test(data.tag))return {error:'invalid'};
      if(data.scale!==undefined){
        if(data.values!==undefined||data.topology!==undefined||!Array.isArray(data.scale)||data.scale.length!==3||
          !data.scale.every((n,i)=>Number.isInteger(n)&&(i===0?n>=0&&n<256:n>=100&&n<=500)))return {error:'invalid'};
        args.push(data.tag,'scale',...data.scale.map(String));
      }else if(data.topology!==undefined){
        if(data.values!==undefined||!['mirror','extend'].includes(data.topology))return {error:'invalid'};
        args.push(data.tag,data.topology);
      }else{
        if(!Array.isArray(data.values)||data.values.length!==6||
          data.values.some(n=>!Number.isInteger(n)||n<0||n>100000))return {error:'invalid'};
        args.push(data.tag,...data.values.map(String));
      }
    }
    const proc=launch(path.join(__dirname,'../native/Displays.exe'),args,{windowsHide:true,stdio:['pipe','pipe','ignore']});
    const transaction=action==='preview';
    const session={id:require('node:crypto').randomUUID(),proc};
    if(transaction)active=session;
    proc.stdin.on('error',()=>{});
    let sent=false,reply,finish,answer={error:'driver'};
    const first=new Promise(resolve=>reply=resolve);
    session.result=new Promise(resolve=>finish=resolve);
    const lines=createInterface({input:proc.stdout});
    lines.on('line',line=>{
      let row;
      try{row=JSON.parse(line)}catch{return}
      if(transaction&&row?.preview&&!sent){
        sent=true;
        reply({id:session.id,until:Date.now()+15000});
      }else answer=row;
    });
    const timer=setTimeout(()=>{
      if(!transaction)proc.kill();
      else if(!session.done)proc.stdin.end('cancel\n');
      reply({error:'timeout'});
    },transaction?26000:6500);
    let closed=false;
    function close(){
      if(closed)return;
      closed=true;
      clearTimeout(timer);
      if(active===session)active=null;
      finish(answer);
      if(!sent)reply(answer);
      else if(!session.done)ended(session.id,answer);
    }
    proc.once('error',close);proc.once('close',close);
    return first;
  }
  request.stop=()=>{if(active&&!active.done)return request('cancel',active.id)};
  return request;
};
