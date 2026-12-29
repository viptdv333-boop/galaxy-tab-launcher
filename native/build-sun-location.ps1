$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  & "$net\csc.exe" "/r:$($ref.FullName)" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll "/r:$meta\Windows.Devices.winmd" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$meta\Windows.Foundation.winmd" /out:SunLocation.exe SunLocation.cs
  if($LASTEXITCODE){throw 'Build failed'}
  $sample=& .\SunLocation.exe test | ConvertFrom-Json
  if($LASTEXITCODE -or $sample.lat -ne 10.2 -or $sample.lon -ne -21.6){throw 'Approximation failed'}
}finally{Pop-Location}
