$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /r:System.Web.Extensions.dll /out:ToastOptions.exe ToastOptions.cs
  if ($LASTEXITCODE) { throw 'ToastOptions compilation failed' }
} finally { Pop-Location }
