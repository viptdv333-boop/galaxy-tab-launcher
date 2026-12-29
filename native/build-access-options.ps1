$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /r:System.Web.Extensions.dll /out:AccessOptions.exe AccessOptions.cs
  if ($LASTEXITCODE) { throw 'AccessOptions compilation failed' }
} finally { Pop-Location }
