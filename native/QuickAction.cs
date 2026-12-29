using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;

// The OS owns these three switches, including exceptions to airplane mode.
// Only access the named toggles in the signed-in desktop's Windows control center.
static class QuickAction {
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string cls,string name);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder text,int length);
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  delegate bool Visit(IntPtr h,IntPtr param);
  [DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr h,Visit visit,IntPtr param);
  static readonly string host=Path.Combine(Environment.SystemDirectory,"ShellHost.exe");
  public static bool Allowed(string key){return key=="orientation"||key=="saver"||key=="airplane";}
  static IntPtr Panel(out int pid){
    var panel=FindWindow("ControlCenterWindow",null);
    pid=0;
    if(panel==IntPtr.Zero||GetWindowThreadProcessId(panel,out pid)==0)return IntPtr.Zero;
    using(var p=Process.GetProcessById(pid)){
      if(!String.Equals(p.MainModule.FileName,host,StringComparison.OrdinalIgnoreCase))return IntPtr.Zero;
    }
    return panel;
  }
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,int message,IntPtr key,IntPtr flags);
  public static bool ReturnToCaller(long window){
    int pid,owner;
    var panel=Panel(out pid);
    var target=new IntPtr(window);
    if(panel==IntPtr.Zero||GetForegroundWindow()!=panel||GetWindowThreadProcessId(target,out owner)==0)return false;
    using(var proc=Process.GetProcessById(owner)){
      if(!String.Equals(Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\node_modules\electron\dist\electron.exe")),proc.MainModule.FileName,StringComparison.OrdinalIgnoreCase))return false;
    }
    bool dismissed=false;
    EnumChildWindows(panel,delegate(IntPtr h,IntPtr unused){
      var cls=new StringBuilder(128);int actual;
      GetClassName(h,cls,128);
      if(cls.ToString()!="Windows.UI.Input.InputSite.WindowClass"||GetWindowThreadProcessId(h,out actual)==0||actual!=pid)return true;
      if(GetForegroundWindow()!=panel)return false;
      // Address Escape to this flyout's input site, never the global keyboard.
      var escape=new IntPtr(27);
      dismissed=PostMessage(h,256,escape,new IntPtr(65537))&&PostMessage(h,257,escape,new IntPtr(-1073676287));
      return false;
    },IntPtr.Zero);
    return dismissed;
  }
  static AutomationElement Button(IntPtr panel,int pid,string key){
    string action=key=="orientation"?"RotationLock":key=="saver"?"BatterySaver":"AirplaneMode";
    var condition=new PropertyCondition(AutomationElement.AutomationIdProperty,"Microsoft.QuickAction."+action);
    AutomationElement button=null;
    EnumChildWindows(panel,delegate(IntPtr h,IntPtr unused){
      var cls=new StringBuilder(128);int actual;
      GetClassName(h,cls,128);
      if(cls.ToString()!="Windows.UI.Input.InputSite.WindowClass"||GetWindowThreadProcessId(h,out actual)==0||actual!=pid)return true;
      try{
        var element=AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants,condition);
        if(element==null||element.Current.ProcessId!=pid||element.Current.ControlType!=ControlType.Button)return true;
        button=element;
        return false;
      }catch{return true;}
    },IntPtr.Zero);
    return button;
  }
  static bool? State(TogglePattern control,string key){
    var state=control.Current.ToggleState;
    if(state==ToggleState.Indeterminate)return null;
    // The launcher lights Auto rotate when Windows Rotation lock is OFF.
    return (state==ToggleState.On) != (key=="orientation");
  }
  public static bool? Query(string key,string target,long requester,out string status){
    status="unavailable";
    if(!Allowed(key))return null;
    try{
      int pid;
      var panel=Panel(out pid);
      var button=panel==IntPtr.Zero?null:Button(panel,pid,key);
      if(button==null){status="missing";return null;}
      var toggle=(TogglePattern)button.GetCurrentPattern(TogglePattern.Pattern);
      var current=State(toggle,key);
      if(!current.HasValue)return null;
      if(!button.Current.IsEnabled){status="disabled";return current;}
      status="ready";
      if(target=="read")return current;
      if(target!="0"&&target!="1"&&target!="toggle")throw new ArgumentException();
      var wanted=target=="toggle"?!current.Value:target=="1";
      if(current.Value==wanted)return current;
      var fg=GetForegroundWindow();
      if(requester<=0||(fg!=panel&&fg.ToInt64()!=requester)){status="cancelled";return current;}
      int check;
      if(Panel(out check)!=panel||check!=pid||State(toggle,key)!=current){status="cancelled";return current;}
      // Never replay after Toggle: the OS may still be processing it.
      status="pending";
      toggle.Toggle();
      for(int i=0;i<18;i++){
        Thread.Sleep(75);
        current=State(toggle,key);
        if(current==wanted){status="ready";break;}
      }
      return current;
    }catch{if(status!="pending")status="unavailable";return null;}
  }
}
