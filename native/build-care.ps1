$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
 & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /codepage:65001 /r:System.Web.Extensions.dll /out:DeviceCare.exe DeviceCare.cs
 if($LASTEXITCODE){throw 'DeviceCare compilation failed'}
}finally{Pop-Location}
