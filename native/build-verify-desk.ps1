$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /target:exe /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:VerifyDesk.exe VerifyDesk.cs VerifySideGesture.cs
  if($LASTEXITCODE){throw 'VerifyDesk compilation failed'}
}finally{Pop-Location}
