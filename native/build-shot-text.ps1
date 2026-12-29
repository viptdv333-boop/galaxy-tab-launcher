$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $net=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
  $meta=Join-Path $env:windir 'System32\WinMetadata'
  $ref=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
  & "$net\csc.exe" "/r:$($ref.FullName)" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$meta\Windows.Storage.winmd" "/r:$meta\Windows.Foundation.winmd" "/r:$meta\Windows.Media.winmd" "/r:$meta\Windows.Graphics.winmd" "/r:$meta\Windows.Globalization.winmd" /main:ShotText /out:ShotText.exe ShotText.cs
  if($LASTEXITCODE){throw 'Screenshot OCR build failed'}
}finally{Pop-Location}