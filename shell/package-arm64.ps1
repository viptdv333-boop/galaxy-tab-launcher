$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $version=(Get-Content 'node_modules/electron/package.json' -Raw | ConvertFrom-Json).version
  & node shell/fetch-electron-arm64.cjs $version
  if($LASTEXITCODE){throw 'Electron download or verification failed'}
  $zip=Join-Path ([IO.Path]::GetTempPath()) "galaxy-electron-arm64/$version/electron-v$version-win32-arm64.zip"
  & .\node_modules\.bin\electron-builder.cmd --win nsis --arm64 --publish never "--config.electronDist=$zip"
  if($LASTEXITCODE){throw 'ARM64 packaging failed'}
} finally { Pop-Location }
