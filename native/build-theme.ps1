$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /target:winexe /out:Theme.exe Theme.cs
  if($LASTEXITCODE){throw 'Theme compilation failed'}
}finally{Pop-Location}
