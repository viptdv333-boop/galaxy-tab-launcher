$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  function Build-ShareHelper([string]$target,[string[]]$sources){
  & "$net\csc.exe" "/r:$($ref.FullName)" /nologo /target:exe /codepage:65001 /r:System.Drawing.dll /r:System.Windows.Forms.dll "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$meta\Windows.ApplicationModel.winmd" "/r:$meta\Windows.Storage.winmd" "/r:$meta\Windows.Foundation.winmd" "/out:$target.exe" "/main:$target" @sources
  if($LASTEXITCODE){throw 'Share helper build failed'}
  }
  Build-ShareHelper ShareShot @('ShareShot.cs')
  Build-ShareHelper FileTransfer @('ShareShot.cs','FileTransfer.cs')
}finally{Pop-Location}