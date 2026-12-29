// Called only on explicit workspace entry, never on login or on a focus event.
module.exports=function makeResume({memory,workspaces,read,key,launch,arrange,sleep,closing,failed}){
  let generation=0;
  return async function resume(n){
    const run=++generation;
    const valid=()=>n>0&&!closing()&&run===generation&&workspaces.active===n&&memory.auto;
    if(!valid())return;
    try{
      if(!await read()||!valid())return;
      for(const {id} of memory.available(n)){
        // A launch may itself have opened another requested application.
        if(!valid()||!await read()||!valid())return;
        if(!memory.claim(n,id))continue;
        const ok=await launch(id).catch(()=>false);
        if(!ok){
          memory.release(n,id);
          if(valid())failed(id);
          continue;
        }
        for(let i=0;i<15&&valid();i++){
          await sleep(300);
          if(!valid())return;
          const rows=await read();
          if(!rows||!valid())return;
          const matches=rows.filter(w=>key(w)===id);
          if(!matches.length)continue;
          if(matches.length===1&&!workspaces.desk(matches[0].id)){
            const windowId=matches[0].id;
            workspaces.edit('assign',n,windowId,new Set([windowId]));
            await arrange(windowId);
          }
          break;
        }
      }
    }catch{if(valid())failed();}
  };
};
