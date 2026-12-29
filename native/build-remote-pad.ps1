$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /platform:x64 /codepage:65001 /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:RemotePad.exe RemotePad.cs
  if($LASTEXITCODE){throw 'Remote pad build failed'}
} finally { Pop-Location }
