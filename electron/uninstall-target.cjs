const path=require('node:path').win32;
const system=path.join(process.env.SystemRoot||'C:\\Windows','System32');
const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const name=s=>norm(s).replace(/\s+(?:v(?:ersion)?\.?\s*)?\d+(?:\.\d+){1,4}$/,'');
function local(raw){
  const value=String(raw||'').trim().replace(/^"([^"]+)"$/,'$1');
  if(!/^[a-z]:\\[^":\x00-\x1f]+$/i.test(value))return '';
  return path.normalize(value).toLowerCase().replace(/\\$/,'');
}
const program=raw=>local(String(raw||'').replace(/,\s*-?\d+\s*$/,''));
const general=new Set(['windows','system32','syswow64','program files','program files (x86)','appdata','users','programdata','programs','desktop','downloads','roaming','local','temp','common files','windowsapps','bin','tools','apps']);
function specific(dir){
  return dir&&dir.length>3&&!general.has(path.basename(dir))&&dir.split('\\').length>=3;
}
function command(r){
  let text=r.command;
  if(!text||/[\0\r\n]/.test(text))return null;
  const msi=text.match(/^(?:"?([A-Z]:\\[^"]*?\\)?msiexec(?:\.exe)?"?)\s+\/[ix]\s*(\{[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\})$/i);
  if(msi&&norm(msi[2])===norm(r.key))return {kind:'msi',file:path.join(system,'msiexec.exe'),args:'/x '+msi[2]+' /norestart'};
  const parts=text.match(/^(?:"([^"]+\.exe)"|([a-z]:\\[^"]+?\.exe))(?:\s+(.+))?$/i);
  if(!parts)return null;
  const file=parts[1]||parts[2],args=parts[3]||'';
  if(!local(file)||!path.isAbsolute(file)||path.normalize(file)!==file)return null;
  const base=path.basename(file).toLowerCase();
  if(!/^(?:unins\d*|uninst\w*|uninstall[^\\]*|[\w -]+uninstall|helper|setup|update|steam|chrome|msedge)\.exe$/i.test(base))return null;
  if(/(?:^|\s)[-\/]+(?:q[nbrf]?|s|silent|verysilent|passive|quiet|force|force-uninstall|purge|delete-data|remove-data|restart)(?:\s|=|$)/i.test(args))return null;
  if(/^(?:update|setup)\.exe$/i.test(base)&&!/(?:^|\s)[/-]+uninstall(?:\s|$)/i.test(args))return null;
  return {kind:'program',file,args};
}
const option=(text,key)=>new RegExp('(?:^|\\s)--'+key+'=(?:"([^"]+)"|(\\S+))','i').exec(text||'')?.slice(1).find(Boolean);
function sameLabel(item,r){
  return name(item.name)===name(r.name)||name(item.name)+' app'===name(r.name);
}
function msiProbes(rows,shortcuts){
  const requests=[];
  rows.forEach((r,index)=>{
    if(local(r.dir)||command(r)?.kind!=='msi')return;
    for(const item of shortcuts){
      const target=local(item.target);
      if(!item.source||!target.endsWith('.exe')||program(r.icon)===target||!sameLabel(item,r))continue;
      requests.push({index,product:r.key,filename:path.basename(item.target)});
    }
  });
  return requests;
}
function matches(item,r,cmd){
  const exe=local(cmd.file),base=path.basename(exe);
  if(item.steam||base==='steam.exe'){
    return /^\d+$/.test(item.steam||'')&&base==='steam.exe'&&norm(r.key)==='steam app '+item.steam&&cmd.args==='steam://uninstall/'+item.steam;
  }
  const target=local(item.target);
  if(!target||!target.endsWith('.exe'))return false;
  const dir=path.dirname(target),app=option(item.arguments,'app-id');
  if(app||['chrome.exe','msedge.exe'].includes(base)){
    return !!app&&/^[a-p]{32}$/.test(app)&&['chrome.exe','msedge.exe'].includes(base)&&
      path.dirname(exe)===dir&&[base,base.replace('.exe','_proxy.exe')].includes(path.basename(target))&&
      app===option(cmd.args,'uninstall-app-id')&&
      (option(item.arguments,'profile-directory')||'Default')===(option(cmd.args,'profile-directory')||'Default');
  }
  if(item.arguments?.trim()&&!/^(?:--source-shortcut-location(?:=\S+)?|--(?:[\w-]+-)?enable-gpu)$/i.test(item.arguments.trim()))return false;
  const location=local(r.dir),icon=program(r.icon);
  const sameName=sameLabel(item,r);
  const exactIcon=icon===target;
  const exactDir=specific(dir)&&dir===path.dirname(exe);
  const installed=specific(location)&&target.startsWith(location+'\\');
  if(location&&specific(location)&&!installed&&!exactIcon)return false;
  if(cmd.kind==='msi')return sameName&&(exactIcon||installed||r.components?.some(file=>local(file)===target));
  if(base==='helper.exe'&&path.basename(path.dirname(exe))!=='uninstall')return false;
  if(!exactDir&&!installed&&!exactIcon)return false;
  if(!exactIcon&&!sameName)return false;
  // A helper must be in the same application tree, even when its registry
  // label happens to be the exact name of a shortcut from another folder.
  return !!(exactDir||specific(dir)&&exe.startsWith(dir+'\\')||installed&&exe.startsWith(location+'\\'));
}
function resolve(item,registry){
  if(item.aumid){
    const [family,app]=item.aumid.split('!');
    if(!registry||!app||!/^[\w.-]+![\w.-]+$/.test(item.aumid)||norm(registry.family)!==norm(family)||!registry.full||
      !registry.apps?.some(key=>norm(key)===norm(app)))return null;
    if(registry.fixed)return {blocked:true};
    return {kind:'package',family:registry.family,full:registry.full,name:item.name,version:registry.version,shared:registry.apps.length>1};
  }
  if((!item.source&&!['registration','path','shell','steam'].includes(item.origin))||item.portable||!Array.isArray(registry))return null;
  const candidates=[];
  for(const r of registry){
    const cmd=command(r);
    if(!cmd||!matches(item,r,cmd))continue;
    candidates.push({...cmd,name:r.name,version:r.version,publisher:r.publisher,hive:r.hive,view:r.view,key:r.key});
  }
  return candidates.length===1?candidates[0]:null;
}
module.exports={resolve,command,msiProbes};
