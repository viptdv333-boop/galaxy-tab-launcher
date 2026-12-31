const {app,shell}=require('electron');
const path=require('node:path'), fs=require('node:fs'), {execFile}=require('node:child_process');
const {createHash}=require('node:crypto');
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const helper=/^(uninstall|удалить |деинсталл|readme|install |help |documentation|документация|сайт )/i;
const cache=new Map();
const roots=()=>[
  path.join(process.env.ProgramData,'Microsoft/Windows/Start Menu/Programs'),
  path.join(app.getPath('appData'),'Microsoft/Windows/Start Menu/Programs'),
  app.getPath('desktop'), path.join(process.env.PUBLIC,'Desktop')
];
async function shortcuts(){
  const items=[],seen=new Set();
  async function walk(dir,recursive){
    let entries;
    try{entries=await fs.promises.readdir(dir,{withFileTypes:true});}catch{return;}
    for(const ent of entries){
      const file=path.join(dir,ent.name);
      if(ent.isSymbolicLink())continue;
      if(ent.isDirectory()&&recursive){await walk(file,true);continue;}
      if(ent.isFile()&&!helper.test(ent.name)&&(/\.(exe|url)$/i.test(ent.name))){
        if(/\.url$/i.test(file)){
          // Only Steam game identifiers, never arbitrary URL handlers.
          try{
            if((await fs.promises.stat(file)).size>16384)continue;
            const steam=(await fs.promises.readFile(file,'utf8')).match(/^URL=steam:\/\/rungameid\/(\d+)\s*$/mi)?.[1];
            if(steam&&!seen.has('steam:'+steam)){
              items.push({id:digest(file),name:path.parse(file).name,steam,source:file});seen.add('steam:'+steam);
            }
          }catch{}
        }else if(!recursive&&!seen.has(file.toLowerCase()+'|')){
          items.push({id:digest(file),name:path.parse(file).name,target:file,portable:true});
          seen.add(file.toLowerCase()+'|');
        }
        continue;
      }
      if(!ent.isFile()||!/[.]lnk$/i.test(ent.name)||helper.test(ent.name))continue;
      try{
        const time=(await fs.promises.stat(file)).mtimeMs;
        let item=cache.get(file);
        if(item?.time!==time){
          const link=shell.readShortcutLink(file);
          if(path.basename(link.target||'').toLowerCase()==='galaxyshell.exe')continue;
          if(path.resolve(link.target).toLowerCase()===process.execPath.toLowerCase()&&link.args?.includes('--android-shell'))continue;
          if(!/^[A-Z]:\\.*\.exe$/i.test(link.target))continue;
          item={source:file,name:path.parse(file).name,target:link.target,arguments:link.args||'',appUserModelId:link.appUserModelId||'',time,id:digest(file)};
          cache.set(file,item);
        }
        await fs.promises.access(item.target);
        const unique=item.target.toLowerCase()+'|'+item.arguments;
        if(!seen.has(unique)){items.push(item);seen.add(unique);}
      }catch{}
    }
  }
  for(const [i,dir] of roots().entries())await walk(dir,i<2);
  const live=new Set(items.map(a=>a.source));
  for(const file of cache.keys())if(!live.has(file))cache.delete(file);
  return items;
}
let packages=[];
const packageFile=()=>path.join(app.getPath('userData'),'apps-cache.json');
function cached(){
  try{
    const entries=JSON.parse(fs.readFileSync(packageFile(),'utf8'));
    packages=entries.filter(row=>typeof row.name==='string'&&/^[\w.-]+![\w.-]+$/.test(row.aumid)&&digest(row.aumid)===row.id);
  }catch{}
  return packages;
}
// Keep packaged desktop apps independent of Explorer. Only hosted apps need a Windows frame.
const script=`[Console]::OutputEncoding=[Text.Encoding]::UTF8
$apps=@(Get-StartApps -ErrorAction Stop | Where-Object {$_.AppID -like '*!*'})
$locations=@{}
$fixed=@{}
Get-AppxPackage -PackageTypeFilter Main -ErrorAction Stop | ForEach-Object {
  $locations[$_.PackageFamilyName]=$_.InstallLocation
  $fixed[$_.PackageFamilyName]=[bool]$_.NonRemovable
}
# Start can still list shortcuts belonging to a removed package.
if(!$locations.Count){throw 'No installed package inventory'}
$apps=@($apps | Where-Object {$locations.ContainsKey($_.AppID.Split('!')[0])})
$types=@{}
foreach($family in @($apps | ForEach-Object {$_.AppID.Split('!')[0]} | Sort-Object -Unique)){
  if(!$locations[$family]){continue}
  try {
    $manifest=[xml][IO.File]::ReadAllText([IO.Path]::Combine($locations[$family],'AppxManifest.xml'))
    foreach($item in $manifest.Package.Applications.Application){
      $types[$family+'!'+$item.Id]=($item.EntryPoint -ne 'Windows.FullTrustApplication' -and $item.RuntimeBehavior -notin @('packagedClassicApp','win32App'))
    }
  }catch{}
}
ConvertTo-Json -Compress -InputObject @($apps | Select-Object Name,AppID,@{Name='Fixed';Expression={$fixed[$_.AppID.Split('!')[0]] -ne $false -or !$types.ContainsKey($_.AppID)}},@{Name='Hosted';Expression={$types[$_.AppID]}})`;
let packageRevision=0,writing=false;
function savePackages(){
  if(writing)return;
  writing=true;
  const entries=packages;
  fs.writeFile(packageFile(),JSON.stringify(entries),()=>{
    writing=false;
    if(entries!==packages)savePackages();
  });
}
function forgetPackage(family){
  // Called only after Windows has confirmed removal for the current account.
  // A scan begun before that confirmation must not republish its old rows.
  packageRevision++;
  packages=packages.filter(row=>row.aumid.split('!')[0].toLowerCase()!==family.toLowerCase());
  savePackages();
}
function storeApps(){
  const revision=packageRevision;
  return new Promise(resolve=>execFile(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:10000},(err,stdout)=>{
      if(revision!==packageRevision)return resolve(packages);
      try{
        const rows=JSON.parse(stdout.replace(/^\uFEFF/,''));
        if(!err&&Array.isArray(rows)&&rows.length)packages=rows.filter(row=>/^[\w.-]+![\w.-]+$/.test(row.AppID)&&!['Калькулятор','Настройки'].includes(row.Name))
          .map(row=>({id:digest(row.AppID),name:row.Name,aumid:row.AppID,hosted:row.Hosted,canRemove:row.Fixed===false}));
      }catch{}
      if(packages.length)savePackages();
      resolve(packages);
    }));
}
function extract(paths){
  if(!paths.length)return Promise.resolve([]);
  return new Promise(resolve=>{
    const child=execFile(path.join(__dirname,'../native/Icons.exe'),[],{timeout:12000,maxBuffer:32000000,windowsHide:true},
      (err,stdout)=>resolve(err?[]:stdout.split(/\r?\n/)));
    child.stdin.on('error',()=>{});
    child.stdin.end(JSON.stringify(paths));
  });
}
function watch(update){
  let timer;
  const again=()=>{clearTimeout(timer);timer=setTimeout(update,1600);};
  const watchers=[];
  roots().forEach((dir,i)=>{
    try{const w=fs.watch(dir,{recursive:i<2},(_,file)=>{if(!file||/\.(lnk|exe|url)$/i.test(file))again();});
      w.on('error',()=>w.close());watchers.push(w);
    }catch{}
  });
  const poll=setInterval(update,300000);
  app.once('before-quit',()=>{clearInterval(poll);clearTimeout(timer);watchers.forEach(w=>w.close());});
}
module.exports={cached,shortcuts,storeApps,extract,watch,forgetPackage};
