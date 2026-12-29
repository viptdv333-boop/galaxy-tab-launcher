// The renderer can act only on the current panel's snapshot.
// Snapshots do not retain text. Only the separate opt-in archive stores it.
// Never run launch strings supplied by a toast.
const {sourceKey}=require('./notice-rules.cjs');
// Use the registered AUMID only. Display names and notification text may
// coincide across unrelated senders and are localized by Windows.
const keepOnClear=new Set([
  'windows.defender.securitycenter','windows.defender','windows.defender.mpuxdlp',
  'microsoft.windows.defender','windows.systemtoast.securityandmaintenance',
  'windows.systemtoast.securitycenter','windows.systemtoast.calling',
  'windows.systemtoast.calling.systemalertnotification','microsoft.sechealthui_8wekyb3d8bbwe!sechealthui'
]);
module.exports=function center({history,control,identify,registered,place,launch,settings,changed,rules,senders=()=>new Map()}){
  const snapshots=new WeakMap(),previews=new WeakMap();
  function destination(appId){
    const key=appId?.toLowerCase()||'';
    if(key.startsWith('windows.systemtoast.print.'))return {section:'printers'};
    if(key==='windows.defender.securitycenter')return {section:'windowsdefender'};
    if(key.startsWith('windows.immersivecontrolpanel_'))return {app:'settings'};
    if(key.startsWith('microsoft.windowscalculator_'))return {app:'calc'};
    const app=key&&registered(key);
    return app?{app}:null;
  }
  return async function handle(win,command){
    if(history&&command?.action==='history'){
      try{
        if(command.op==='frequency'){
          if(!history.enabled())return {status:'ok',enabled:false,counts:{}};
          // The renderer already counts its current snapshot. Only send aggregate
          // counts of archived entries that are no longer in that snapshot.
          const data=await history.request('read');
          if(data.status!=='ok'||!data.enabled)return {status:'ok',enabled:false,counts:{}};
          const live=snapshots.get(win),counts={},cutoff=Date.now()-86400000;
          for(const row of data.rows){
            if(!row.appId||row.time<cutoff||live?.has(row.id+'.'+row.time))continue;
            const source=sourceKey(row.appId.toLowerCase());
            if(!rules?.disabled(source))counts[source]=(counts[source]||0)+1;
          }
          return {status:'ok',enabled:true,counts};
        }
        if(command.op==='open'){
          const row=await history.request('resolve',command.token);
          const target=row&&destination(row.appId);
          if(!target)return null;
          const ok=await (target.app?launch(target.app):settings(target.section));
          return {status:ok?'ok':'error'};
        }
        if(!['read','clear','enable','disable'].includes(command.op))return null;
        const data=await history.request(command.op);
        if(data.status!=='ok')return data;
        const apps=new Map();
        const items=data.rows.map(row=>{
          const {time,title,body,dismissed,appId}=row,token=row.id+'.'+time;
          const source=sourceKey(appId.toLowerCase()||row.name);
          if(!apps.has(source))apps.set(source,{source,...identify(row),name:row.name||'Windows',canOpen:!!destination(appId)});
          return {token,time,title,body,dismissed,source,until:rules?.until(source,token)||0};
        });
        return {status:'ok',enabled:data.enabled,items,apps:[...apps.values()]};
      }catch{return {status:'error'}}
    }
    // A shortcut gets only toasts with a registered Windows app ID. The
    // display-name fallback used to paint badges cannot identify private text.
    if(command?.action==='preview'){
      const key=command.appKey;
      if(typeof key!=='string'||!key||key.length>128)return null;
      const snapshot={key,entries:new Map()};
      previews.set(win,snapshot);
      const data=await control('Notifications.exe','read');
      if(previews.get(win)!==snapshot||data?.status!=='ok'||!Array.isArray(data.items))return null;
      history?.observe(data.items);
      const items=[];
      for(const item of data.items){
        if(destination(item.appId)?.app!==key)continue;
        const source=sourceKey(item.appId.toLowerCase()),token=item.id+'.'+item.time;
        if(rules?.disabled(source)||rules?.until(source,token)||snapshot.entries.has(token))continue;
        const {title,body,time}=item;
        snapshot.entries.set(token,{source,id:item.id,appId:item.appId});
        items.push({token,source,appKey:key,time,title,body});
      }
      return {status:'ok',items};
    }
    if(command?.action==='preview-dismiss'||command?.action==='preview-open'){
      const card=previews.get(win),token=command.token;
      const entry=card?.entries.get(token);
      if(!entry||card.key!==command.appKey||typeof token!=='string'||!/^\d+\.\d+$/.test(token)||
         rules?.disabled(entry.source)||rules?.until(entry.source,token))return null;
      if(command.action==='preview-open'){
        // Only re-activate the registered sender. Never follow URIs from a toast.
        if(entry.opening||destination(entry.appId)?.app!==card.key)return null;
        entry.opening=true;
        try{
          const ok=await launch(card.key);
          if(ok)card.entries.delete(token);
          return {status:ok?'ok':'error'};
        }finally{entry.opening=false}
      }
      if(entry.opening)return null;
      card.entries.delete(token);
      const result=await control('Notifications.exe','dismiss',token);
      if(result?.status!=='ok'||!Array.isArray(result.removed)||!result.removed.includes(entry.id))return null;
      history?.dismissed([token]);changed();return {status:'ok',removed:[token]};
    }
    if(command===undefined){
      const snapshot=new Map();
      const data=await control('Notifications.exe','read');
      if(!Array.isArray(data?.items)){snapshots.delete(win);return rules?{status:data?.status||'error',blocked:rules.blocked()}:data;}
      if(data.status==='ok')history?.observe(data.items);
      const items=data.items.flatMap(item=>{
        const {id,time,appId}=item;
        const action=destination(appId);
        const token=String(id)+'.'+String(time);
        const source=appId?sourceKey(appId.toLowerCase()):undefined;
        if(rules?.disabled(source))return [];
        const identity=identify(item);
        const retain=identity?.critical===true||keepOnClear.has(appId?.toLowerCase());
        snapshot.set(token,{id,action,source,name:item.name,retain});
        const row={...item,...identity,token,canOpen:!!action,canPlace:!!(place&&action?.app),source};
        // A name-only match may supply an icon, but cannot bind a notification to a shortcut.
        if(row.appKey&&action?.app!==row.appKey)row.unverifiedApp=true;
        if(retain)row.keepOnClear=true;
        if(rules)row.until=rules.until(source,token);
        delete row.appId;
        return row;
      });
      snapshots.set(win,snapshot);
      return {status:data.status,items,...(rules?{blocked:rules.blocked()}:{})};
    }
    if(rules&&command?.action==='sources')return {status:'ok',sources:[...senders().values()]};
    const snap=snapshots.get(win);
    if(rules&&command?.action==='enable'&&rules.disabled(command.source)){
      if(!rules.mute(command.source,null,false))return {status:'error'};
      changed();return {status:'ok'};
    }
    if(rules&&command?.action==='disable'){
      const sender=senders().get(command.source);
      if(!sender||!rules.mute(sender.source,sender.name,true))return {status:'error'};
      changed();return {status:'ok'};
    }
    if(!snap)return null;
    const active=t=>snap.has(t)&&!rules?.disabled(snap.get(t).source)&&!rules?.until(snap.get(t).source,t);
    if(rules&&command?.action==='snooze'){
      const target=snap.get(command.token);
      if(!target||!rules.snooze(target.source,command.token,command.minutes))return {status:'error'};
      changed();return {status:'ok',until:rules.until(target.source,command.token)};
    }
    if(rules&&command?.action==='mute'){
      const target=snap.get(command.token);
      if(!target?.source||!rules.mute(target.source,target.name,true))return {status:'error'};
      changed();return {status:'ok'};
    }
    if(command?.action==='lift'||command?.action==='drop'){
      const key=snap.get(command.token)?.action?.app;
      if(!place||!key||!active(command.token))return null;
      return place(win,key,command);
    }
    if(command?.action==='open'){
      const target=snap.get(command.token)?.action;
      if(!target||!active(command.token))return null;
      const ok=await (target.app?launch(target.app):settings(target.section));
      return {status:ok?'ok':'error'};
    }
    const clear=command?.action==='clear';
    if((!clear&&command?.action!=='dismiss')||!Array.isArray(command.tokens)||!command.tokens.length||command.tokens.length>100)return null;
    const tokens=[...new Set(command.tokens)];
    if(!tokens.every(t=>typeof t==='string'&&/^\d+\.\d+$/.test(t)&&active(t)))return null;
    const batch=tokens.filter(t=>!clear||!snap.get(t).retain).map(t=>[t,snap.get(t)]);
    if(!batch.length)return {status:'ok',removed:[]};
    // Reserve only the selected entries. Restore failed items to this snapshot
    // so a second gesture can retry without waiting for the next panel read.
    for(const [t] of batch)snap.delete(t);
    const removed=[];
    try{
      const result=await control('Notifications.exe','dismiss',batch.map(([t])=>t).join(','));
      if(result?.status!=='ok'||!Array.isArray(result.removed))return null;
      for(const [t,item] of batch)if(result.removed.includes(item.id))removed.push(t);
      if(removed.length){history?.dismissed(removed);changed()}
      return {status:'ok',removed};
    }finally{
      if(snapshots.get(win)===snap)for(const [t,item] of batch)if(!removed.includes(t))snap.set(t,item);
    }
  };
};
