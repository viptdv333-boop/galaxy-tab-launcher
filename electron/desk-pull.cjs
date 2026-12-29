// The desktop supplies its last saved workspace, never the target HWND.
// Only a recent pull on the same foreground window can consume this ticket.
module.exports=function deskPull({spaces,current,send,list,layout,open,now=Date.now}){
  let pending,serial=0;
  function start(id){
    if(typeof id!=='string'||!/^\d+-\d+$/.test(id)||!current(id))return;
    pending={id,ticket:++serial,until:now()+1600};
    send({deskPull:serial});
  }
  async function finish(ticket,preferred){
    if(!pending||ticket!==pending.ticket)return false;
    const {id,until}=pending;
    pending=null;
    const valid=()=>serial===ticket&&now()<=until&&current(id);
    if(!valid()||!Number.isInteger(preferred)||preferred<1||preferred>4)return false;
    const rows=await list();
    if(!valid()||!rows?.some(w=>w.id===id&&!w.minimized))return false;
    const original=spaces.desk(id);
    const desk=original||spaces.active||preferred;
    if(!await layout('deskpull',id))return false;
    if(!current(id)||spaces.desk(id)!==original){
      if(!original)await layout('undesk',id);
      return false;
    }
    const assign=n=>spaces.edit('assign',n,id,new Set([id]));
    if(!original&&!assign(desk)){await layout('undesk',id);return false}
    spaces.placed(id);
    let ok=false;
    try{
      ok=await open(spaces.members(id,rows));
      return ok?desk:false;
    }finally{
      if(!ok&&!original&&spaces.desk(id)===desk){
        assign(0);
        await layout('undesk',id);
        if(current(id))await layout('full',id);
      }
    }
  }
  return {start,finish};
};
