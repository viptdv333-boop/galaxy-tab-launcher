// Favorites persist application identities. Window references and titles
// are session-only and are checked against a fresh list before each action.
module.exports=function({favorites,windowKey,workspaces,recent,now=Date.now}){
  const bound=new Map(),pending=new Map();
  // Claim a new window for the exact icon the user tapped. A repeated tap
  // before Windows reports it must not open a second window.
  async function launch(key,slot,view,start){
    const prev=pending.get(key);
    if(prev&&prev.until>now())return prev.slot===slot;
    const req={slot,before:view.list.map(identify),until:now()+12000};
    pending.set(key,req);
    let started=false;
    try{started=!!await start();return started}
    finally{if(!started&&pending.get(key)===req)pending.delete(key)}
  }
  const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.instance===b.instance;
  const identify=w=>w&&({id:w.id,instance:w.instance});
  function view(windows,pins=favorites.list()){
    const result=new Map(),groups=new Map();
    for(const p of pins){
      if(p.members||p.parts)continue;
      const key=p.baseKey||p.appKey;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(p.appKey);
    }
    for(const [key,req] of pending){
      const slots=groups.get(key);
      if(!slots||slots.length<2||!slots.includes(req.slot)||req.until<=now())pending.delete(key);
    }
    const live=recent.order(windows);
    const rows=new Map();
    for(const w of live){
      const id=windowKey(w);
      if(!groups.has(id))continue;
      if(!rows.has(id))rows.set(id,[]);
      rows.get(id).push(w);
    }
    for(const [key,slots] of groups){
      const list=rows.get(key)||[];
      const assigned=new Map();
      // Changing foreground or reordering icons must not swap their windows.
      const order=slots.slice().sort((a,b)=>Number(b===key)-Number(a===key));
      if(slots.length>1){
        for(const slot of order){
          const w=list.find(v=>same(v,bound.get(slot))&&!assigned.has(v));
          if(w)assigned.set(w,slot);
        }
      }
      const req=pending.get(key);
      if(req){
        const arrived=list.find(w=>!assigned.has(w)&&!req.before.some(row=>same(row,w)));
        if([...assigned.values()].includes(req.slot))pending.delete(key);
        else if(arrived){assigned.set(arrived,req.slot);pending.delete(key)}
      }
      for(const slot of order){
        if(![...assigned.values()].includes(slot)){
          const w=list.find(v=>!assigned.has(v));
          if(w)assigned.set(w,slot);
        }
      }
      for(const [position,slot] of slots.entries()){
        const selected=list.find(w=>assigned.get(w)===slot);
        result.set(slot,{selected,list,assigned,multiple:slots.length>1,number:position+1});
      }
    }
    bound.clear();
    for(const [slot,v] of result)if(v.multiple&&v.selected)bound.set(slot,identify(v.selected));
    return result;
  }
  function menu(item,windows,member=false){
    // A folder child has no individually bound pin. Do not rebuild or
    // overwrite the bindings of other favorites while viewing its windows.
    const pins=favorites.list();
    const list=member?recent.order(windows.filter(w=>windowKey(w)===item.appKey)):null;
    const v=member?{list,selected:list[0]}:view(windows,pins).get(item.appKey);
    if(!v)return item;
    const choices=v.list.length>1?v.list.map(w=>({
      ...identify(w),title:w.title||item.name,desk:workspaces.desk(w.id),minimized:!!w.minimized,
      selected:w===v.selected,canPin:!member&&!v.assigned.has(w)&&pins.length<10
    })):[];
    return {...item,running:!!v.selected,selectedWindow:identify(v.selected),choices};
  }
  function choose(item,choice,windows,pin){
    const requested=item.choices?.find(w=>same(w,choice));
    if(!requested)return;
    const v=view(windows).get(item.appKey);
    const w=v?.list.find(row=>same(row,requested));
    if(!w)return;
    if(!pin)return w;
    if(!requested.canPin||v.assigned.has(w))return;
    const key=favorites.addWindow(item.appKey);
    if(!key)return;
    if(v.selected)bound.set(item.appKey,identify(v.selected));
    bound.set(key,identify(w));
    return w;
  }
  function placement(item,cmd){
    if(cmd?.action!=='place-window'||!['left','right','top','bottom','popup'].includes(cmd.zone))return;
    const offered=item.choices?.length?item.choices:[item.selectedWindow];
    return offered.find(w=>w?.instance&&same(w,cmd));
  }
  return {view,menu,choose,same,placement,launch};
};
