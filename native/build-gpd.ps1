$ErrorActionPreference='Stop'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe /platform:x64 /out:"$PSScriptRoot\GpdToolLauncher.exe" "$PSScriptRoot\GpdToolLauncher.cs"
if($LASTEXITCODE){throw 'GPD launcher build failed'}
