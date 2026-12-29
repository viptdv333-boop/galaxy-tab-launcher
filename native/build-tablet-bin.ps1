$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  $fx="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
  & "$fx\csc.exe" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll /out:TabletBin.exe TabletBin.cs
  if($LASTEXITCODE){throw 'File helper compilation failed'}
} finally { Pop-Location }
