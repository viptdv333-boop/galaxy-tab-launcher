using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Runtime.InteropServices;

// GPD's overlay is a tool window, invisible to normal task enumerators.
// Let the installed single-instance tool recreate its own rendering surface.
class GpdToolLauncher {
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string c,string t);
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")]static extern bool ShowWindowAsync(IntPtr h,int cmd);
  [DllImport("user32.dll")]static extern bool AllowSetForegroundWindow(int pid);
  static readonly string file=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"GPD","GPDTool.exe");
  static IntPtr Find(){
    var h=FindWindow("GPDTool","GPD Tool");
    int pid;
    if(h==IntPtr.Zero||GetWindowThreadProcessId(h,out pid)==0)return IntPtr.Zero;
    try{
      using(var p=Process.GetProcessById(pid))
        if(string.Equals(p.MainModule.FileName,file,StringComparison.OrdinalIgnoreCase))return h;
    }catch{}
    return IntPtr.Zero;
  }
  static bool Ready(IntPtr h){
    return h!=IntPtr.Zero&&IsWindowVisible(h)&&!IsIconic(h)&&GetForegroundWindow()==h;
  }
  static bool Open(){
    if(!File.Exists(file))return false;
    var h=Find();
    if(Ready(h))return true;
    if(h!=IntPtr.Zero){
      int pid;GetWindowThreadProcessId(h,out pid);
      if(pid>0)AllowSetForegroundWindow(pid);
      if(IsWindowVisible(h)){
        if(IsIconic(h))ShowWindowAsync(h,9);
        SetForegroundWindow(h);
        Thread.Sleep(140);
        if(Ready(h))return true;
      }
    }
    using(var p=Process.Start(new ProcessStartInfo(file){
      WorkingDirectory=Path.GetDirectoryName(file),UseShellExecute=true,WindowStyle=ProcessWindowStyle.Normal
    })){}
    for(int i=0;i<60;i++){
      Thread.Sleep(75);
      h=Find();
      if(Ready(h)){
        Thread.Sleep(170);
        if(Ready(h))return true;
      }
      // A tray restore may finish after the normal startup animation.
      // Only retry a late restore if this is still the foreground window.
      if(h!=IntPtr.Zero&&IsWindowVisible(h)&&(i==5||
          (i>5&&i%6==0&&GetForegroundWindow()==h&&IsIconic(h)))){
        if(IsIconic(h))ShowWindowAsync(h,9);
        SetForegroundWindow(h);
      }
    }
    return false;
  }
  static void Main(){try{Console.WriteLine(Open()?"true":"false");}catch{Console.WriteLine("false");}}
}
