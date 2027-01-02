const {execFile}=require('node:child_process');
const path=require('node:path');
const {sourceKey}=require('./notice-rules.cjs');
// Registry coordinates stay in the main process. Windows can give the
// shortcut and its installed-program entry different names or versions.
function registrationId(row){
  if(!row?.key||!row.hive||!row.view)return null;
  return 'installed:'+sourceKey(JSON.stringify([row.hive,row.view,row.key].map(s=>s.toLowerCase())));
}
const script=String.raw`
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$ErrorActionPreference='Stop'
$rows=[Collections.Generic.List[object]]::new()
$warnings=0
foreach($hive in 'LocalMachine','CurrentUser'){
 foreach($view in 'Registry64','Registry32'){
  if($hive -eq 'CurrentUser' -and $view -eq 'Registry32'){continue}
  $root=$base=$null
  try{
   $base=[Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view)
   $root=$base.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Uninstall')
   if(!$root){continue}
   foreach($key in $root.GetSubKeyNames()){
    $k=$null
    try{
     $k=$root.OpenSubKey($key)
     if(!$k -or $k.GetValue('SystemComponent') -eq 1 -or $k.GetValue('ParentKeyName')){continue}
     $name=[string]$k.GetValue('DisplayName')
     if(!$name.Trim()){continue}
     $rows.Add(@{hive=$hive;view=$view;key=$key;name=$name.Trim();version=[string]$k.GetValue('DisplayVersion');publisher=[string]$k.GetValue('Publisher');size=[string]$k.GetValue('EstimatedSize');date=[string]$k.GetValue('InstallDate')})
    }catch{$warnings++}finally{if($k){$k.Dispose()}}
   }
  }catch{$warnings++}finally{if($root){$root.Dispose()};if($base){$base.Dispose()}}
 }
}
$packages=@{}
try{
 Get-AppxPackage -PackageTypeFilter Main | ForEach-Object {
  $packages[$_.PackageFamilyName]=@{version=[string]$_.Version;publisher=[string]$_.Publisher;fixed=[bool]$_.NonRemovable}
 }
}catch{$warnings++}
ConvertTo-Json -Compress -Depth 4 -InputObject @{packages=$packages;rows=$rows.ToArray();warnings=$warnings}
`;
function inventory(){
  return new Promise(done=>execFile(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NonInteractive','-NoProfile','-Command',script],{windowsHide:true,timeout:14000,maxBuffer:2097152},(err,out)=>{
      try{done(err?null:JSON.parse(out.replace(/^\uFEFF/,'')))}catch{done(null)}
    }));
}
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
function merge(catalog,find,data){
  const records=new Map(),byName=new Map(),packages=new Map(),matches=new Set();
  for(const info of data?.rows||[]){
    if(!info.name?.trim())continue;
    const name=info.name.trim().slice(0,220);
    const key=norm(name),id=registrationId(info)||'installed:'+sourceKey(JSON.stringify([key,info.version,info.publisher]));
    if(records.has(id))continue;
    const size=Number(info.size);
    const date=/^\d{8}$/.test(info.date)?info.date:null;
    const stamp=date&&Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T12:00:00Z');
    const row={id,name,kind:'desktop',version:info.version?.slice(0,100),publisher:info.publisher?.slice(0,180),
      bytes:Number.isSafeInteger(size)&&size>0&&size<2147483648?size*1024:null,stamp:stamp||null};
    records.set(id,row);byName.set(key,byName.has(key)?null:row);
  }
  for(const [family,pkg] of Object.entries(data?.packages||{}))packages.set(family.toLowerCase(),pkg);
  const entries=new Map(),claimed=new Set(),labels=new Set(),ambiguous=new Set(),rows=[];
  for(const item of catalog){
    const entry=find(item.id);
    if(!entry||entries.has(item.id))continue;
    entries.set(item.id,{entry,item});
    if(entry.registrationId)claimed.add(entry.registrationId);
    if(!entry.aumid&&!entry.portable&&entry.target&&!entry.arguments){
      const label=norm(item.name);
      if(labels.has(label))ambiguous.add(label);
      labels.add(label);
    }
  }
  for(const {entry,item} of entries.values()){
    const family=entry.aumid?.split('!')[0]?.toLowerCase()||(item.id==='calc'?'microsoft.windowscalculator_8wekyb3d8bbwe':'');
    const pkg=packages.get(family);
    // An exact label is only a display fallback for an unmatched 1:1
    // shortcut. It must never enable uninstall or override a verified link.
    let meta;
    if(!family&&!entry.portable){
      if(entry.registrationId)meta=records.get(entry.registrationId);
      else if(!entry.arguments&&entry.target&&!ambiguous.has(norm(item.name))){
        const candidate=byName.get(norm(item.name));
        if(candidate&&!claimed.has(candidate.id))meta=candidate;
      }
    }
    if(meta)matches.add(meta.id);
    const publisher=pkg?.publisher?.match(/(?:^|,\s*)O=(?:"([^"]+)"|([^,]+))/);
    rows.push({...meta,id:item.id,name:item.name,launchable:true,
      registeredName:meta&&norm(meta.name)!==norm(item.name)?meta.name:undefined,
      kind:family?'package':item.id==='settings'||item.id==='files'?'system':entry.portable?'portable':meta?'desktop':'shortcut',
      version:pkg?.version||meta?.version,publisher:publisher?.[1]||publisher?.[2]||meta?.publisher,
      ...(item.desktopFile?{desktopFile:true}:{}),removable:!!item.removable&&!pkg?.fixed});
  }
  for(const [id,row] of records)if(!matches.has(id))rows.push(row);
  return {rows,partial:!data||!!data.warnings};
}
module.exports={merge,inventory,registrationId};

module.exports.service=({catalog,find,senders,rules,changed,launch,details,read=inventory})=>{
  let task;
  const source=id=>[...senders().values()].find(row=>row.appKey===id);
  const scan=()=>task||(task=read().finally(()=>{task=null}));
  return async request=>{
    const {action,id,value}=request||{};
    if(action==='list'){
      const data=await scan();
      const result=merge(catalog(),find,data);
      for(const row of result.rows){
        const sender=source(row.id);
        if(sender)row.notifications=!rules.disabled(sender.source);
      }
      return result;
    }
    if(action==='icons'&&Array.isArray(value)&&value.length<=20){
      const keys=new Set(value);
      return catalog().filter(a=>keys.has(a.id)&&a.icon?.startsWith('data:image/')).map(a=>[a.id,a.icon]);
    }
    if(typeof id!=='string'||!find(id))return false;
    if(action==='open')return !!await launch(id);
    if(action==='details')return details(id);
    if(action==='notify'&&typeof value==='boolean'){
      const sender=source(id);
      if(!sender||rules.disabled(sender.source)!==value)return false;
      if(!rules.mute(sender.source,sender.name,!value))return false;
      changed();return true;
    }
    return false;
  };
};
