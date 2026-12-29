const {windowToken}=require('./desk-session.cjs');
// The caption chooses the exact foreground window. The picker only receives
// a ticket and can return a workspace number, never a different window ID.
module.exports=function captionMove({spaces,list,front,picker,show,open,undesk}){
  let ticket=0,pending;
  function start(row){
    const token=windowToken(row),from=token&&spaces.desk(row.id);
    if(!from||row.minimized||!front(row.id))return false;
    pending={ticket:++ticket,token,id:row.id,from};
    show({captionMove:{ticket,from}});
    return true;
  }
  async function finish(serial,to){
    if(!pending||pending.ticket!==serial||!Number.isInteger(to)||to<0||to>4||!picker())return false;
    const {id,token,from}=pending;pending=null;
    const valid=()=>serial===ticket&&picker()&&spaces.desk(id)===from;
    const rows=await list();
    if(!valid()||!rows?.some(row=>row.id===id&&windowToken(row)===token))return false;
    const assign=n=>spaces.edit('assign',n,id,new Set([id]));
    if(to!==from&&!assign(to))return false;
    let applied=false;
    try{
      if(to===0&&!await undesk(id))return false;
      applied=await open(id);
      return applied;
    }finally{
      // Restore membership on a failed activation, but only for the same
      // instance if it still belongs to this transfer.
      if(!applied&&to!==from&&ticket===serial&&spaces.desk(id)===to){
        const live=await list();
        if(ticket===serial&&spaces.desk(id)===to&&live?.some(w=>w.id===id&&windowToken(w)===token))assign(from);
      }
    }
  }
  return {start,finish};
};
