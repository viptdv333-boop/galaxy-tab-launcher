$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /codepage:65001 /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:ScreenPng.exe ScreenPng.cs
  if($LASTEXITCODE){throw 'Screen helper build failed'}
}finally{Pop-Location}
