$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $seven=Get-ChildItem (Join-Path $env:LOCALAPPDATA 'electron-builder/Cache/7zip@1.0.0') -Recurse -Filter '7za.exe' |
    Select-Object -First 1 -ExpandProperty FullName
  if(!$seven){throw 'Electron Builder 7-Zip was not found'}
  & node verify-packaged-runtime.cjs release/win-unpacked
  if($LASTEXITCODE){throw 'Packaged runtime failed'}
  & node verify-installer-contents.cjs $seven
  if($LASTEXITCODE){throw 'Installer content verification failed'}
} finally { Pop-Location }
