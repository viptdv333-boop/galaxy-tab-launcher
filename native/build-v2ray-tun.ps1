$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  $fx="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
  & "$fx\csc.exe" /nologo /target:winexe /codepage:65001 /lib:"$fx\WPF" /r:UIAutomationClient.dll /r:UIAutomationTypes.dll /r:WindowsBase.dll /out:V2rayTun.exe V2rayTun.cs
  if($LASTEXITCODE){throw 'TUN helper compilation failed'}
} finally { Pop-Location }
