$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /out:AppStart.exe AppStart.cs
  if($LASTEXITCODE){throw 'AppStart compilation failed'}
}finally{Pop-Location}
