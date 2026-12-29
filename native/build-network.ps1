$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  & "$net\csc.exe" /nologo /target:exe /platform:x64 /codepage:65001 "/r:$($ref.FullName)" /r:System.Web.Extensions.dll "/r:$meta\Windows.Networking.winmd" "/r:$meta\Windows.System.winmd" "/r:$meta\Windows.Foundation.winmd" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" /out:NetworkUsage.exe NetworkUsage.cs
  if($LASTEXITCODE){throw 'Network usage build failed'}
} finally { Pop-Location }
