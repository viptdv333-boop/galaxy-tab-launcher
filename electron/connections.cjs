module.exports=function connections(run){
  const offered=new WeakMap(),reading=new WeakMap();
  let switching=false,unpairing=false;
  const devices=new WeakMap(),issued=new WeakMap(),btReading=new WeakMap();
  const valid=value=>typeof value==='string'&&/^[A-F0-9]{64}$/.test(value);
  return async function request(win,action,token){
    if(action==='bluetooth'){
      const revision={};btReading.set(win,revision);
      const result=await run(['bluetooth']);
      if(btReading.get(win)===revision){
        const items=result?.status==='ok'?result.items||[]:[];
        devices.set(win,new Map(items.map(item=>[item.token,item.name])));
      }
      return result;
    }
    if(action==='bluetooth-info'){
      const name=devices.get(win)?.get(token);
      if(!valid(token)||!name||unpairing)return null;
      const request={name,token};
      issued.set(win,request);
      const result=await run([action,token]);
      if(issued.get(win)!==request||devices.get(win)?.get(token)!==name||
        result?.status!=='ok'||result.name!==name||!valid(result.ticket))return null;
      request.ticket=result.ticket;
      return {status:'ok'};
    }
    if(action==='unpair'){
      const entry=issued.get(win);
      if(!valid(token)||unpairing||entry?.token!==token||!valid(entry.ticket)||
         devices.get(win)?.get(token)!==entry.name)return null;
      issued.delete(win);devices.delete(win);btReading.delete(win);
      unpairing=true;
      try{return await run([action,token,entry.ticket]);}
      finally{unpairing=false;}
    }
    if(action==='connect'||action==='join'){
      const list=offered.get(win);
      if(!list||switching)return null;
      let payload;
      if(action==='connect'){
        if(!valid(token)||!list.saved.has(token))return null;
      }else{
        if(!token||typeof token!=='object')return null;
        const {adapter,name,security,password,save,hidden,source}=token;
        if(!valid(adapter)||!list.radios.has(adapter)||typeof name!=='string'||!name.trim()||
          Buffer.byteLength(name)>32||/[\x00-\x1f\x7f]/.test(name)||
          !['wpa2','wpa3','open'].includes(security)||typeof password!=='string'||
          (security==='open'?password!=='':!/^[ -~]{8,63}$/.test(password))||
          typeof save!=='boolean'||typeof hidden!=='boolean')return null;
        if(source!=='manual'){
          const item=list.near.get(source);
          if(!item||item.name!==name||item.adapter!==adapter||item.security!==security||hidden)return null;
        }
        payload={adapter,name,security,password,save,hidden};
      }
      offered.delete(win);reading.delete(win);
      switching=true;
      try{return payload?await run(['join'],payload):await run(['connect',token]);}
      finally{switching=false;}
    }
    if(!['wifi','scan','current'].includes(action))return null;
    const ticket={},wifi=action==='wifi'||action==='scan';
    if(wifi)reading.set(win,ticket);
    const result=await run([action]);
    if(wifi&&reading.get(win)===ticket){
      const rows=result?.status==='ok'?result.items||[]:[];
      offered.set(win,{
        radios:new Set((result?.radios||[]).map(n=>n.token)),
        saved:new Set(rows.filter(n=>!n.connected&&n.saved!==false).map(n=>n.token)),
        near:new Map(rows.filter(n=>n.nearby&&!n.connected&&!n.saved).map(n=>[n.token,n]))
      });
    }
    return result;
  }
};
