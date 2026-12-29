const path=require('node:path').win32;
const caps=['location','webcam','microphone'];
const boolean=value=>typeof value==='boolean'?value:null;
const stamp=(time,now)=>Number.isSafeInteger(time)&&time>0&&time<=now?time:null;
// Keep file paths, user names and raw registry identifiers out of the renderer.
function summary(raw,catalog,find,icons,now=Date.now()){
  if(!raw||!caps.every(k=>Array.isArray(raw[k]?.rows)))return null;
  const apps=new Map();
  for(const item of catalog||[]){
    const row=find(item.id);
    if(!row)continue;
    const family=row.aumid?.split('!')[0]||(item.id==='calc'?'Microsoft.WindowsCalculator_8wekyb3d8bbwe':'');
    for(const key of [family,!row.arguments&&row.target]){
      if(!key)continue;
      const id=key.toLowerCase();
      if(!apps.has(id))apps.set(id,item);
    }
  }
  const marks={},out={};
  for(const key of caps){
    const info=raw[key],rows=[];
    for(const item of info.rows){
      if(typeof item?.id!=='string'||!item.id)continue;
      const desktop=item.desktop===true;
      const id=desktop?item.id.replaceAll('#','\\'):item.id;
      const alias=id.toLowerCase(),app=apps.get(alias);
      const ref=require('node:crypto').createHash('sha256').update(alias).digest('hex').slice(0,24);
      const base=path.basename(id),short=desktop?base:base.replace(/_[a-z0-9]{13}$/i,'');
      const name=(app?.name||short||'Приложение Windows').slice(0,150);
      const start=stamp(item.start,now),stop=stamp(item.stop,now);
      if(app?.id&&icons?.[app.id])marks[app.id]=icons[app.id];
      rows.push({ref,name,appKey:app?.id,desktop,grant:item.prompt?'ask':boolean(item.grant),
        start,stop:start&&stop>=start?stop:null});
    }
    out[key]={device:boolean(info.device),apps:boolean(info.apps),classic:boolean(info.classic),partial:!!info.partial,rows};
  }
  return {at:now,items:out,marks};
}
module.exports={summary};
