// HWND/PID pairs expire with this launcher session. Never store them on disk.
module.exports=function workspaces({announce,memory,now=Date.now}){
  const owners=new Map(),pending=new Map(),unplaced=new Set(),shown=new Set();
  function attach(id,n){
    if(n===desk(id))return;
    shown.delete(id);
    if(n){owners.set(id,n);unplaced.add(id);}
    else{owners.delete(id);unplaced.delete(id);}
  }
  // Arrange each newly assigned window once. Later moves, sizes and maximize choices belong to the user.
  function slot(id){
    if(!unplaced.has(id))return -1;
    const group=desk(id);
    return [...owners.keys()].filter(k=>desk(k)===group).indexOf(id);
  }
  function placed(id){unplaced.delete(id);shown.add(id);}
  function opened(ids){for(const id of ids)if(owners.has(id))shown.add(id);}
  function visible(row){return !row.minimized||!shown.has(row.id);} 
  let current=0;
  function activate(id){
    if(current===id)return;
    current=id;
    announce(id);
  }
  function desk(id){return owners.get(id)||0;}
  function edit(action,n,id,visible){
    if(!Number.isInteger(n)||n<0||n>4)return false;
    if(action==='assign'){
      if(!visible.has(id)||typeof id!=='string'||!/^\d+-\d+$/.test(id))return false;
      attach(id,n);memory?.assign(id,n);memory?.flush();
    }else if(action==='drop'&&n){
      for(const [k,v] of owners)if(v===n)attach(k,0);
      memory?.drop(n);memory?.flush();
      if(current===n)activate(0);
      for(const [k,v] of pending)if(v.desk===n)pending.delete(k);
    }else if(action==='enter')activate(n);
    else return false;
    return true;
  }
  function sync(rows){
    memory?.observe(rows,attach,desk);
    const visible=new Set(rows.map(w=>w.id));
    for(const id of owners.keys())if(!visible.has(id))attach(id,0);
    for(const [key,p] of pending)if(now()>p.expires)pending.delete(key);
  }
  function expect(key){
    if(!current)return;
    const request={desk:current,expires:now()+15000};
    pending.set(key,request);
    return ()=>{if(pending.get(key)===request)pending.delete(key)};
  }
  function foreground(id,key){
    if(!id)return;
    const req=key&&pending.get(key);
    if(req){
      pending.delete(key);
      if(now()<=req.expires&&!owners.has(id)){
        attach(id,req.desk);memory?.assign(id,req.desk);memory?.flush();
      }
    }
    if(owners.has(id))activate(desk(id));
  }
  // A native layout succeeded. A linked task cannot span two desk pages.
  // Prefer the source pane's desk. Other instances of those apps stay put.
  function link(ids,keys){
    if(!Array.isArray(ids)||![2,3].includes(ids.length)||new Set(ids).size!==ids.length||
      !ids.every(id=>typeof id==='string'&&/^\d+-\d+$/.test(id)))return false;
    let n=ids.map(desk).find(Boolean);
    // Both new windows may be ready before the debounced foreground
    // notification. Consume only the app keys of this confirmed layout.
    if(Array.isArray(keys)&&keys.length===ids.length){
      const requests=new Set(keys.map(key=>pending.get(key)).filter(p=>p&&p.expires>=now()).map(p=>p.desk));
      if(!n&&requests.size===1)n=[...requests][0];
      if(n)for(const key of keys)if(pending.get(key)?.desk===n)pending.delete(key);
    }
    if(!n)return false;
    for(const id of ids){
      if(desk(id)!==n){attach(id,n);memory?.assign(id,n)}
      placed(id);
    }
    memory?.flush();
    return true;
  }
  // A drop of the whole card commits once. Do not move the surviving
  // panes if a window closed, was reused or changed desks during the drag.
  function transferSplit(n,request,rows,layouts,allowed){
    const {ids,tokens,from}=request||{};
    if(!Number.isInteger(n)||n<0||n>4||n===from||!Array.isArray(rows)||!Array.isArray(ids)||
      ![2,3].includes(ids.length)||!Array.isArray(tokens)||ids.length!==tokens.length)return false;
    const {splitIndex}=require('../src/recentSplits.mjs');
    const {windowToken}=require('./desk-session.cjs');
    const layout=splitIndex(rows,layouts).get(ids[0]);
    if(!layout||ids.length!==layout.ids.length)return false;
    const live=new Map(rows.map(w=>[w.id,w]));
    if(!ids.every((id,i)=>allowed.has(id)&&layout.ids[i]===id&&desk(id)===from&&
      tokens[i]&&tokens[i]===windowToken(live.get(id))))return false;
    for(const id of ids){
      attach(id,n);
      if(n)placed(id);
      memory?.assign(id,n);
    }
    memory?.flush();
    return true;
  }
  function members(id,rows){
    const n=desk(id);
    if(!n)return [id];
    return [id,...rows.filter(w=>w.id!==id&&desk(w.id)===n).map(w=>w.id)];
  }
  function order(rows){
    // Prefer the instance that belongs to the open workspace.
    return current?[...rows.filter(w=>desk(w.id)===current),...rows.filter(w=>desk(w.id)!==current)]:rows;
  }
  return {desk,edit,link,transferSplit,slot,placed,opened,visible,sync,expect,foreground,members,activate,order,get active(){return current}};
};
