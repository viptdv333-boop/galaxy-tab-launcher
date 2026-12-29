$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /platform:x64 /codepage:65001 /out:Comfort.exe Comfort.cs
  if($LASTEXITCODE){throw 'Comfort filter build failed'}
} finally { Pop-Location }
