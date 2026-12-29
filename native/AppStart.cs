using System;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

// Activate an installed application by registered AppUserModelID, without a shell:AppsFolder window.
class AppStart {
  [ComImport,Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IApplicationActivationManager {
    [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)]string app,
      [MarshalAs(UnmanagedType.LPWStr)]string args,uint options,out uint processId);
  }
  [DllImport("ole32.dll")]static extern int CoAllowSetForegroundWindow([MarshalAs(UnmanagedType.IUnknown)]object proxy,IntPtr reserved);
  [STAThread]static int Main(string[] args){
    if(args.Length!=1||!Regex.IsMatch(args[0],@"\A[A-Za-z0-9_.-]+![A-Za-z0-9_.-]+\z")||args[0].Length>130)return 2;
    try{
      var type=Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"),true);
      var manager=(IApplicationActivationManager)Activator.CreateInstance(type);
      CoAllowSetForegroundWindow(manager,IntPtr.Zero);
      uint pid;
      int hr=manager.ActivateApplication(args[0],null,2,out pid); // AO_NOERRORUI
      if(hr<0||pid==0){Console.Error.WriteLine("activation 0x"+hr.ToString("X8"));return 1;}
      Console.WriteLine(pid);
      return 0;
    }catch(Exception ex){Console.Error.WriteLine("activation 0x"+ex.HResult.ToString("X8"));return 1;}
  }
}
