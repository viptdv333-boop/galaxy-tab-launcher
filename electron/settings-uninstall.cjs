// Settings runs its own Electron main process. Only the owning process may
// answer the private modal, and its renderer receives no uninstall command.
const {randomUUID}=require('node:crypto');
function ask(proc,options){
  const ticket=randomUUID();
  return new Promise(resolve=>{
    const finish=response=>{
      proc.off('message',reply);
      proc.off('disconnect',cancel);
      proc.off('exit',cancel);
      resolve({response});
    };
    const cancel=()=>finish(0);
    function reply(msg){
      if(msg?.removalReply===ticket)finish(msg.response===1?1:0);
    }
    if(!proc.connected)return cancel();
    proc.on('message',reply);proc.once('disconnect',cancel);proc.once('exit',cancel);
    try{proc.send({removalPrompt:ticket,options},error=>{if(error)cancel()})}catch{cancel()}
  });
}
async function answer(channel,win,msg,dialog){
  if(!channel.connected||typeof msg.removalPrompt!=='string')return;
  const ready=()=>win&&!win.isDestroyed()&&win.isVisible()&&win.isFocused();
  let response=0;
  try{
    if(ready()){
      const result=await dialog.showMessageBox(win,msg.options);
      if(!win.isDestroyed()&&win.isVisible()&&result.response===1)response=1;
    }
  }catch{}
  if(channel.connected)channel.send({removalReply:msg.removalPrompt,response},()=>{});
}
module.exports={ask,answer};
