$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  & "$net\csc.exe" /nologo /target:exe /platform:x64 /codepage:65001 "/r:$($ref.FullName)" /r:System.Web.Extensions.dll "/r:$meta\Windows.Media.winmd" "/r:$meta\Windows.ApplicationModel.winmd" "/r:$meta\Windows.Management.winmd" "/r:$meta\Windows.System.winmd" "/r:$meta\Windows.Foundation.winmd" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$net\WPF\UIAutomationClient.dll" "/r:$net\WPF\UIAutomationTypes.dll" "/r:$net\WPF\WindowsBase.dll" /out:ProjectionInfo.exe ProjectionInfo.cs
  if($LASTEXITCODE){throw 'Projection info build failed'}
} finally { Pop-Location }
