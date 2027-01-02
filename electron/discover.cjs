const {app,shell}=require('electron');
const path=require('node:path'), fs=require('node:fs'), {execFile}=require('node:child_process');
const {merge,digest}=require('./catalog-merge.cjs');
const msc={comexp:'Службы компонентов',compmgmt:'Управление компьютером',eventvwr:'Просмотр событий',perfmon:'Системный монитор',printmanagement:'Управление печатью',secpol:'Локальная политика безопасности',services:'Службы',taskschd:'Планировщик задач',wf:'Брандмауэр Windows'};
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
          items.push({id:digest(file),name:path.parse(file).name,target:file,portable:true,desktopFile:dir===app.getPath("desktop"),canRemove:dir===app.getPath("desktop")});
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
          if(link.target&&path.resolve(link.target).toLowerCase()===process.execPath.toLowerCase()&&link.args?.includes('--android-shell'))continue;
          let target=link.target||'',name=path.parse(file).name;
          const ext=path.extname(target).toLowerCase(),stem=path.parse(target).name.toLowerCase();
          const system=path.join(process.env.SystemRoot,'System32');
          if(!target&&recursive&&/^Control Panel$/i.test(name)){
            target=path.join(system,'control.exe');name='Панель управления';
          }else if(ext==='.msc'){
            if(path.dirname(target).toLowerCase()!==system.toLowerCase()||!Object.hasOwn(msc,stem))continue;
            if(app.getLocale?.().startsWith('ru'))name=msc[stem];
          }else if(/\.(cmd|bat)$/i.test(target)){
            // Only explicit Windows links, never stray scripts or startup jobs.
            if(/\\Startup\\/i.test(file))continue;
          }else if(ext!=='.exe')continue;
          if(!/^[A-Z]:\\/i.test(target))continue;
          item={source:file,name,target,arguments:link.args||'',appUserModelId:link.appUserModelId||'',time,id:digest(file)};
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
        if(!err&&Array.isArray(rows)&&rows.length)packages=rows.filter(row=>/^[\w.-]+![\w.-]+$/.test(row.AppID)&&!/^(?:Microsoft\.WindowsCalculator_|windows\.immersivecontrolpanel_)/i.test(row.AppID))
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
const portableRoots=()=>[app.getPath('downloads'),app.getPath('desktop'),app.getPath('documents'),
  path.join(process.env.LOCALAPPDATA,'Programs'),path.join(app.getPath('home'),'PortableApps'),path.join(app.getPath('home'),'Apps')];
let previous=[],loadedPaths=false,changed=()=>{};
const observed=new Set();
function observe(file){
  if(!file||!/^([A-Z]):\\.*\.exe$/i.test(file)||observed.size>=128||observed.has(file.toLowerCase())||
      /\\(?:Windows|WindowsApps|Temp|node_modules|Package Cache|Installer|WinSxS|steamapps|GalaxyTunnel)\\/i.test(file)||
      /^(?:electron|GalaxyShell|GalaxyTunnel|TabletPanel|WindowSwitch)\.exe$/i.test(path.basename(file)))return;
  observed.add(file.toLowerCase());changed();
}
// Only loose programs found in user file locations qualify for file removal.
// Never offer to recycle a registered application's executable or a running process.
function looseProgram(file){
  const under=dir=>file.toLowerCase().startsWith(path.resolve(dir).toLowerCase()+path.sep);
  if([process.env.SystemRoot,process.env.ProgramFiles,process.env['ProgramFiles(x86)'],
      process.env.ProgramData,process.env.LOCALAPPDATA,process.env.APPDATA].filter(Boolean).some(under))return false;
  return portableRoots().some(under)||/^[A-Z]:\\(?:PortableApps|Portable|Apps|Портативные)\\/i.test(file);
}
async function additional(links){
  const knownFile=path.join(app.getPath('userData'),'portable-paths.json');
  if(!loadedPaths){
    loadedPaths=true;
    try{
      const paths=JSON.parse(await fs.promises.readFile(knownFile,'utf8'));
      if(Array.isArray(paths))for(const file of paths.slice(0,128))if(typeof file==='string')observed.add(file);
    }catch{}
  }
  const payload={targets:links.map(a=>a.target).filter(Boolean),roots:portableRoots(),running:[...observed]};
  const rows=await new Promise(resolve=>{
    const proc=execFile(path.join(__dirname,'../native/ProgramScan.exe'),[],{windowsHide:true,timeout:30000,maxBuffer:4194304},
      (err,stdout)=>{
        if(!err)try{
          const list=JSON.parse(stdout.replace(/^\uFEFF/,''));
          if(Array.isArray(list))return resolve(list);
        }catch{}
        resolve(null);
      });
    proc.stdin.on('error',()=>{});proc.stdin.end(JSON.stringify(payload));
  });
  if(!rows)return previous;
  const next=[];
  for(const r of rows){
    if(r.steam&&/^\d+$/.test(r.steam)){
      next.push({name:r.name,steam:r.steam,id:digest('steam:'+r.steam),origin:'steam',iconFile:r.iconFile});continue;
    }
    if(!r.name||!/^[A-Z]:\\.*\.exe$/i.test(r.target))continue;
    next.push({name:r.name,target:r.target,origin:r.origin,...(r.origin==='portable'&&looseProgram(r.target)?{desktopFile:true}:{}),portable:['portable','running'].includes(r.origin),id:digest('exe:'+r.target.toLowerCase())});
  }
  const paths=next.filter(a=>a.origin==='running').map(a=>a.target);
  if(paths.length||payload.running.length)
    await fs.promises.writeFile(knownFile,JSON.stringify(paths)).catch(()=>{});
  return previous=next;
}
function watch(update){
  let timer;
  const again=()=>{clearTimeout(timer);timer=setTimeout(update,1600);};
  const watchers=[];
  changed=again;
  [...new Set([...roots(),...portableRoots()])].forEach((dir,i)=>{
    try{const w=fs.watch(dir,{recursive:true},(_,file)=>{if(!file||(/\.(lnk|exe|url)$/i.test(file)&&!/(^|[\\/])(?:node_modules|\.git|temp|cache|dist|obj|venv)[\\/]/i.test(file)))again();});
      w.on('error',()=>w.close());watchers.push(w);
    }catch{}
  });
  const poll=setInterval(update,120000);
  app.once('before-quit',()=>{clearInterval(poll);clearTimeout(timer);watchers.forEach(w=>w.close());});
}
module.exports={merge,additional,observe,cached,shortcuts,storeApps,extract,watch,forgetPackage};
