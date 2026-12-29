$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  & "$net\csc.exe" "/r:$($ref.FullName)" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll "/r:$meta\Windows.Devices.winmd" "/r:$meta\Windows.Networking.winmd" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$meta\Windows.ApplicationModel.winmd" "/r:$meta\Windows.Storage.winmd" "/r:$meta\Windows.Foundation.winmd" /out:VerifyBluetooth.exe VerifyBluetooth.cs
  if($LASTEXITCODE){throw 'Connections helper build failed'}
}finally{Pop-Location}