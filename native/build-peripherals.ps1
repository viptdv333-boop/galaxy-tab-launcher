$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /platform:x64 /codepage:65001 /r:System.Web.Extensions.dll /out:Peripherals.exe Peripherals.cs Printers.cs
  if($LASTEXITCODE){throw 'Peripheral settings build failed'}
} finally { Pop-Location }
