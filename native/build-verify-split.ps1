$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /target:exe /main:TestDivider /r:System.Windows.Forms.dll /lib:"$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF" /r:UIAutomationClient.dll /r:UIAutomationTypes.dll /r:WindowsBase.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /out:VerifySplit.exe VerifySplit.cs VerifyBubbleRemoval.cs VerifyPaneHeaders.cs VerifySides.cs VerifyPopup.cs VerifyHeader.cs VerifyDexGesture.cs VerifySideGesture.cs TouchEdge.cs ScreenInput.cs AppContact.cs SideEdge.cs SideSplit.cs PopupPanel.cs PopupRemoval.cs PopupTuck.cs DeskCaption.cs GpdOverlay.cs TabletPanel.cs TouchEdit.cs SplitPanel.cs SplitHeaders.cs TriplePanel.cs WindowSwitch.cs OsInterop.cs
  if($LASTEXITCODE){throw 'Divider test compilation failed'}
}finally{Pop-Location}
