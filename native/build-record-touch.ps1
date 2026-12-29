$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /target:exe /platform:x64 /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:RecordTouch.exe ScreenInput.cs RecordTouch.cs
  if($LASTEXITCODE){throw 'RecordTouch compilation failed'}
}finally{Pop-Location}
