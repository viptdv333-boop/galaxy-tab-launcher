$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /codepage:65001 /target:winexe /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:AndroidSwitch.exe AndroidSwitch.cs QuickReturn.cs
  if($LASTEXITCODE){throw 'Switch compilation failed'}
  Start-Process -FilePath "$PSScriptRoot\AndroidSwitch.exe" -ArgumentList '--icon' -WindowStyle Hidden -Wait
}finally{Pop-Location}