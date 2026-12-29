// Private to the main process. Only a resolved package identity or a registered
// interactive uninstall program reaches the executor. No command shell parsing.
const {execFile}=require('node:child_process');
const path=require('node:path');
const powershell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
function invoke(script,data,timeout=14000){
  const prologue="[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)\n$ErrorActionPreference='Stop'\n$inputData=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))|ConvertFrom-Json\n";
  return new Promise((resolve,reject)=>{
    const proc=execFile(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',prologue+script],
      {windowsHide:true,timeout,maxBuffer:4194304},(err,out)=>{
        if(err)return reject(new Error('Windows helper failed'));
        try{resolve(JSON.parse(out.replace(/^\uFEFF/,'')))}catch{reject(new Error('Invalid Windows result'))}
      });
    proc.stdin.on('error',()=>{});
    proc.stdin.end(Buffer.from(JSON.stringify(data)).toString('base64')+'\n');
  });
}
const readProgram=String.raw`
if($inputData.family){
  $list=@(Get-AppxPackage -PackageTypeFilter Main | Where-Object { $_.PackageFamilyName -eq $inputData.family })
  if($list.Count -ne 1){'null'; return}
  $pkg=$list[0]
  $manifest=Get-AppxPackageManifest -Package $pkg.PackageFullName
  $apps=@($manifest.Package.Applications.Application | ForEach-Object {[string]$_.Id})
  ConvertTo-Json -Compress -InputObject @{family=$pkg.PackageFamilyName;full=$pkg.PackageFullName;fixed=[bool]$pkg.NonRemovable;apps=$apps;version=[string]$pkg.Version}
  return
}
$rows=[Collections.Generic.List[object]]::new()
foreach($hive in 'LocalMachine','CurrentUser'){
 foreach($view in 'Registry64','Registry32'){
  if($hive -eq 'CurrentUser' -and $view -eq 'Registry32'){continue}
  $base=$root=$null
  try{
    $base=[Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view)
    $root=$base.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Uninstall')
    if(!$root){continue}
    foreach($key in $root.GetSubKeyNames()){
      $k=$null
      try{
        $k=$root.OpenSubKey($key)
        if(!$k -or $k.GetValue('NoRemove') -eq 1 -or $k.GetValue('SystemComponent') -eq 1 -or $k.GetValue('ParentKeyName')){continue}
        $name=[string]$k.GetValue('DisplayName')
        $command=[string]$k.GetValue('UninstallString')
        if(!$name.Trim() -or !$command.Trim()){continue}
        $rows.Add(@{hive=$hive;view=$view;key=$key;name=$name.Trim();command=$command.Trim();
          icon=[string]$k.GetValue('DisplayIcon');dir=[string]$k.GetValue('InstallLocation');
          publisher=[string]$k.GetValue('Publisher');version=[string]$k.GetValue('DisplayVersion')})
      }catch{}finally{if($k){$k.Dispose()}}
    }
  }finally{if($root){$root.Dispose()};if($base){$base.Dispose()}}
 }
}
ConvertTo-Json -Compress -InputObject $rows.ToArray()
`;
const execute=`
if($inputData.kind -eq 'package'){
  $pkg=@(Get-AppxPackage -PackageTypeFilter Main | Where-Object {$_.PackageFullName -eq $inputData.full -and $_.PackageFamilyName -eq $inputData.family -and !$_.NonRemovable})
  if($pkg.Count -ne 1){'false';return}
  Remove-AppxPackage -Package $pkg[0].PackageFullName -ErrorAction Stop
  if(Get-AppxPackage -PackageTypeFilter Main | Where-Object {$_.PackageFamilyName -eq $inputData.family}){'false'}else{'true'}
  return
}
$start=[Diagnostics.ProcessStartInfo]::new()
$start.FileName=$inputData.file
$start.Arguments=$inputData.args
$start.WorkingDirectory=[IO.Path]::GetDirectoryName($start.FileName)
$start.UseShellExecute=$true
try{
  $child=[Diagnostics.Process]::Start($start)
  if(!$child){'false';return}
  $child.WaitForExit()
  if($child.ExitCode -in 0,1641,3010){'true'}elseif($child.ExitCode -in 1602,1223){'"cancel"'}else{'false'}
}catch [ComponentModel.Win32Exception]{
  if($_.Exception.NativeErrorCode -eq 1223){'"cancel"'}else{'false'}
}
`;
// Read the cached MSI in read-only mode. ComponentPath does not trigger repair.
// An unregistered executable with the same name must not inherit an uninstall action.
const componentQuery="SELECT `Component`.`ComponentId` FROM `Component`,`File` WHERE `Component`.`KeyPath`=`File`.`File` AND `Component`.`Component`=`File`.`Component_` AND `File`.`FileName`=?";
const componentScript=String.raw`
$installer=New-Object -ComObject WindowsInstaller.Installer
$cacheDir=[IO.Path]::Combine($env:SystemRoot,'Installer')
$found=[Collections.Generic.List[object]]::new()
foreach($entry in $inputData.requests){
  $view=$null
  try{
    $cache=$installer.ProductInfo($entry.product,'LocalPackage')
    if([IO.Path]::GetDirectoryName($cache) -ne $cacheDir -or [IO.Path]::GetExtension($cache) -ne '.msi'){continue}
    $db=$installer.OpenDatabase($cache,0)
    $view=$db.OpenView('${componentQuery}')
    $params=$installer.CreateRecord(1)
    $params.StringData(1)=$entry.filename
    $view.Execute($params)
    while($row=$view.Fetch()){
      $file=$installer.ComponentPath($entry.product,$row.StringData(1))
      if($file){$found.Add(@{index=$entry.index;file=$file})}
    }
  }catch{}finally{if($view){$view.Close()}}
}
ConvertTo-Json -Compress -InputObject $found.ToArray()
`;
exports.inventory=async(family,shortcuts=[])=>{
  const rows=await invoke(readProgram,{family});
  if(family||!shortcuts.length)return rows;
  const requests=require('./uninstall-target.cjs').msiProbes(rows,shortcuts);
  if(requests.length){
    const hits=await invoke(componentScript,{requests},5000).catch(()=>[]);
    for(const {index,file} of hits)(rows[index].components??=[]).push(file);
  }
  return rows;
};
exports.launch=plan=>invoke(execute,plan,0);
