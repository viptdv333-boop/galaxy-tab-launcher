$ErrorActionPreference='Stop'
$net=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
& "$net\csc.exe" /nologo /target:exe /platform:x64 "/r:$net\WPF\UIAutomationClient.dll" "/r:$net\WPF\UIAutomationTypes.dll" "/r:$net\WPF\WindowsBase.dll" "/out:$PSScriptRoot\CastView.exe" "$PSScriptRoot\CastView.cs"
if($LASTEXITCODE){throw 'Cast view build failed'}
