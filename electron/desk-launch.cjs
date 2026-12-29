// A launch acknowledgement alone is not proof that a new window exists.
// Match the installed entry against fresh top-level windows before assigning it.
module.exports=function makeDeskLaunch({known,list,key,loaded,launch,another,spaces,open,allowed,front,sleep}){
  let pending=null;
  function cancel(n){
    if(pending&&pending.n===n)pending=null;
  }
  async function run(n,app,newWindow=false){
    if(!Number.isInteger(n)||n<1||n>4||typeof app!=='string'||!known(app))return 'invalid';
    if(newWindow&&(!another?.known(app)||another.canonical(app)!==app))return 'invalid';
    if(pending||!allowed())return 'busy';
    const token=pending={n};
    const active=()=>pending===token&&allowed();
    try{
      const before=await list();
      if(!active())return 'cancelled';
      if(!before)return 'inventory';
      const matches=w=>key(w)===app;
      if(newWindow){
        if(!before.some(matches))return 'gone';
        if(!another.known(app)||another.canonical(app)!==app)return 'invalid';
      }else if(before.some(matches))return 'exists';
      const existing=new Set(before.map(w=>w.id));
      if(!await (newWindow?another.open(app):launch(app)))return 'failed';
      let previous=null;
      for(let attempt=0;attempt<50&&active();attempt++){
        await sleep(attempt<6?130:280);
        if(!active())break;
        const windows=await list();
        if(!active())break;
        if(!windows){previous=null;continue;}
        const rows=windows.filter(w=>!existing.has(w.id)&&loaded(w)&&matches(w));
        const foreground=front();
        const current=rows.length===1?rows[0]:newWindow?null:rows.find(w=>w.id===foreground);
        // Skip transient splash windows, ambiguous launches and reused handles.
        if(!current||current.id!==previous?.id||current.instance!==previous.instance){
          previous=current&&{id:current.id,instance:current.instance};
          continue;
        }
        if(spaces.desk(current.id)&&spaces.desk(current.id)!==n)return 'exists';
        if(!spaces.edit('assign',n,current.id,new Set(windows.map(w=>w.id))))return 'unplaced';
        // Don't steal focus from a different program the user switched to.
        if(foreground&&foreground!==current.id&&windows.some(w=>w.id===foreground&&!w.minimized))return 'assigned';
        if(await open(spaces.members(current.id,windows)))return 'opened';
        return 'assigned';
      }
      return active()?'unplaced':'cancelled';
    }catch{return 'failed'}
    finally{if(pending===token)pending=null}
  }
  return {run,cancel};
};
