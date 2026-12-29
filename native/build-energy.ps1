$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
 & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll /out:Energy.exe Energy.cs
 if($LASTEXITCODE){throw 'Energy compilation failed'}
}finally{Pop-Location}
