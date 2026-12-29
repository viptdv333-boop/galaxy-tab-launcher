$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /r:System.Web.Extensions.dll /out:SystemPages.exe /platform:x64 /r:Microsoft.CSharp.dll SystemPages.cs
  if ($LASTEXITCODE) { throw 'SystemPages compilation failed' }
} finally { Pop-Location }
