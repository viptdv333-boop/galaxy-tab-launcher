$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & node build-locales.cjs
  if($LASTEXITCODE){throw 'Shell language build failed'}
  & $compiler /nologo /codepage:65001 /target:winexe /main:GalaxyShell /win32icon:..\native\Android.ico /r:System.Drawing.dll /r:System.Windows.Forms.dll /out:GalaxyShell.release.exe GalaxyShell.cs AndroidTray.cs ExplorerHandoff.cs ShellText.cs
  if($LASTEXITCODE){throw 'Shell build failed'}
}finally{Pop-Location}
