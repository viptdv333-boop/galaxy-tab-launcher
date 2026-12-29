$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /r:System.Web.Extensions.dll /out:PrivacyUsage.exe /platform:x64 PrivacyUsage.cs ConsentStatus.cs
  if ($LASTEXITCODE) { throw 'PrivacyUsage compilation failed' }
} finally { Pop-Location }
