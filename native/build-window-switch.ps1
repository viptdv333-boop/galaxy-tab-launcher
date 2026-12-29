param([switch]$Stage)
$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  $output=if($Stage){'WindowSwitch.next.exe'}else{'WindowSwitch.exe'}
  & $compiler /nologo /target:winexe /r:System.Drawing.dll /r:System.Web.Extensions.dll /out:$output WindowSwitch.cs
  if($LASTEXITCODE){throw 'WindowSwitch compilation failed'}
}finally{Pop-Location}
