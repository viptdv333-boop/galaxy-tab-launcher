$ErrorActionPreference='Stop'
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /r:System.Windows.Forms.dll "/out:$PSScriptRoot\Sleep.exe" "$PSScriptRoot\Sleep.cs"
if($LASTEXITCODE){throw 'Sleep helper compilation failed'}
