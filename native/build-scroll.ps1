param([switch]$Verify)
$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $net=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
  $refs=@("/r:$net\WPF\UIAutomationClient.dll","/r:$net\WPF\UIAutomationTypes.dll","/r:$net\WPF\WindowsBase.dll")
  & "$net\csc.exe" /nologo /target:exe /out:ScrollShot.exe @refs ScrollShot.cs
  if($LASTEXITCODE){throw 'ScrollShot compilation failed'}
  if($Verify){
    & "$net\csc.exe" /nologo /target:exe /main:VerifyScroll /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:VerifyScroll.exe @refs ScrollShot.cs VerifyScroll.cs
    if($LASTEXITCODE){throw 'VerifyScroll compilation failed'}
    & .\VerifyScroll.exe
    if($LASTEXITCODE){throw 'Scroll verification failed'}
  }
}finally{Pop-Location}
