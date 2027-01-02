$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /codepage:65001 /target:exe /platform:anycpu /r:System.Web.Extensions.dll /r:Microsoft.CSharp.dll /out:ProgramScan.exe ProgramScan.cs
  if($LASTEXITCODE){throw 'Program discovery compilation failed'}
  & $compiler /nologo /target:winexe /platform:anycpu /out:FileOpen.exe FileOpen.cs
  if($LASTEXITCODE){throw 'File opener compilation failed'}
  & $compiler /nologo /target:winexe /main:TabletPanel /r:System.Windows.Forms.dll /lib:"$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF" /r:UIAutomationClient.dll /r:UIAutomationTypes.dll /r:WindowsBase.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /out:TabletPanel.next.exe TouchEdge.cs ScreenInput.cs AppContact.cs SideEdge.cs SideSplit.cs PopupPanel.cs PopupRemoval.cs PopupTuck.cs DeskCaption.cs GpdOverlay.cs TabletPanel.cs TouchEdit.cs SplitPanel.cs SplitHeaders.cs TriplePanel.cs WindowSwitch.cs OsInterop.cs
  if($LASTEXITCODE){throw 'Panel compilation failed'}
}finally{Pop-Location}