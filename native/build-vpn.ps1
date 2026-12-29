$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll /out:VpnPanel.exe VpnPanel.cs
  if($LASTEXITCODE){throw 'VPN panel compilation failed'}
} finally { Pop-Location }
