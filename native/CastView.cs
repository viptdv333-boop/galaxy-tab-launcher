using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;

// Only identify the Cast flyout. No device names or connection actions.
class CastView {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out int pid);
  [StructLayout(LayoutKind.Explicit,Size=40)] struct Input {
    [FieldOffset(0)] public int type;
    [FieldOffset(8)] public ushort vk;
    [FieldOffset(12)] public int flags;
  }
  [DllImport("user32.dll")] static extern int SendInput(int n,Input[] inputs,int size);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int value,int size);
  static bool IsCast(IntPtr handle) {
    int cloaked;
    if(handle==IntPtr.Zero||!IsWindowVisible(handle)||(DwmGetWindowAttribute(handle,14,out cloaked,4)==0&&cloaked!=0))return false;
    try{
      int pid;GetWindowThreadProcessId(handle,out pid);
      using(var p=Process.GetProcessById(pid)){
        if(p.ProcessName!="ShellExperienceHost"&&p.ProcessName!="ShellHost")return false;
      }
      var root=AutomationElement.FromHandle(handle);
      var id=AutomationElement.AutomationIdProperty;
      return root.FindFirst(TreeScope.Descendants,new OrCondition(
        new PropertyCondition(id,"DevicesFlowFrameRepaint"),
        new PropertyCondition(id,"AvailableDisplaysTextBlock"),
        new PropertyCondition(id,"ListViewDevices")))!=null;
    }catch{return false;}
  }
  [MTAThread] static int Main(string[] args) {
    if(args.Length==1&&args[0]=="check")return IsCast(GetForegroundWindow())?0:1;
    if(args.Length>=1&&args[0]=="dismiss"){
      var h=GetForegroundWindow();
      var escape=new[]{new Input{type=1,vk=27},new Input{type=1,vk=27,flags=2}};
      if(!IsCast(h)||GetForegroundWindow()!=h)return 1;
      if(SendInput(2,escape,40)!=2)return 1;
      for(int i=0;i<22&&GetForegroundWindow()==h;i++)Thread.Sleep(20);
      Console.WriteLine("true");return 0;
    }
    var clock=Stopwatch.StartNew();
    while(clock.ElapsedMilliseconds<6000){
      var h=GetForegroundWindow();
      if(IsCast(h)){
        Console.WriteLine("opened");Console.Out.Flush();
        // The same CoreWindow can be reused by other flyouts.
        for(int misses=0;misses<3;){
          Thread.Sleep(500);
          misses=GetForegroundWindow()==h&&IsCast(h)?0:misses+1;
        }
        return 0;
      }
      Thread.Sleep(140);
    }
    return 1;
  }
}
