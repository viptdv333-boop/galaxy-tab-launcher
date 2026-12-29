using System;
using System.Diagnostics;
using System.Linq;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Automation;

// Only address the TUN switch of a running v2rayN on the current desktop.
// Never launch a client, simulate global input, or change the system proxy.
static class V2rayTun {
    const int Off=10,On=11,Absent=12,Conflict=13,Missing=14,Denied=15,Cancelled=16,Timeout=17,Changed=18,Error=19;
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Entry {
        public uint size,usage,pid; public UIntPtr heap;
        public uint module,threads,parent; public int priority; public uint flags;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string name;
    }
    [DllImport("kernel32")] static extern IntPtr CreateToolhelp32Snapshot(uint flags,uint pid);
    [DllImport("kernel32",CharSet=CharSet.Unicode)] static extern bool Process32First(IntPtr snapshot,ref Entry e);
    [DllImport("kernel32",CharSet=CharSet.Unicode)] static extern bool Process32Next(IntPtr snapshot,ref Entry e);
    [DllImport("kernel32")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32")] static extern bool ProcessIdToSessionId(uint pid,out uint session);
    static readonly int session=Process.GetCurrentProcess().SessionId;
    static bool OwnSession(uint id){uint s;return ProcessIdToSessionId(id,out s)&&s==session;}
    static int State(out uint id){
        id=0;
        var snap=CreateToolhelp32Snapshot(2,0);
        if(snap==new IntPtr(-1))return Error;
        uint owner=0;bool multiple=false;
        try{
            Entry e=new Entry();e.size=(uint)Marshal.SizeOf(typeof(Entry));
            if(!Process32First(snap,ref e))return Error;
            do{
                if(string.Equals(e.name,"v2rayN.exe",StringComparison.OrdinalIgnoreCase)&&OwnSession(e.pid)){
                    if(id!=0)return Conflict;
                    id=e.pid;
                }
                if(string.Equals(e.name,"sing-box.exe",StringComparison.OrdinalIgnoreCase)&&OwnSession(e.pid)){
                    if(owner!=0&&owner!=e.parent)multiple=true;
                    owner=e.parent;
                }
            }while(Process32Next(snap,ref e));
        }finally{CloseHandle(snap);}
        if(id==0)return Absent;
        bool up=NetworkInterface.GetAllNetworkInterfaces().Any(n=>
            n.Name.Equals("singbox_tun",StringComparison.OrdinalIgnoreCase)&&
            n.Description.StartsWith("sing-tun",StringComparison.OrdinalIgnoreCase)&&
            n.OperationalStatus==OperationalStatus.Up&&n.GetIPProperties().UnicastAddresses.Count>0);
        if(!up)return Off;
        return owner==id&&!multiple?On:Conflict;
    }
    delegate bool Visit(IntPtr h,IntPtr arg);
    [DllImport("user32")] static extern bool EnumWindows(Visit fn,IntPtr arg);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint id);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder text,int size);
    static IntPtr MainWindow(uint pid){
        IntPtr found=IntPtr.Zero;
        EnumWindows(delegate(IntPtr h,IntPtr unused){
            uint owner;GetWindowThreadProcessId(h,out owner);if(owner!=pid)return true;
            var b=new StringBuilder(128);GetWindowText(h,b,b.Capacity);
            if(!b.ToString().StartsWith("v2rayN - V",StringComparison.OrdinalIgnoreCase))return true;
            found=h;return false;
        },IntPtr.Zero);
        return found;
    }
    static TogglePattern Find(uint pid){
        var h=MainWindow(pid);if(h==IntPtr.Zero)return null;
        var root=AutomationElement.FromHandle(h);
        if(root==null||root.Current.ProcessId!=pid)return null;
        var list=root.FindAll(TreeScope.Descendants,new OrCondition(
            new PropertyCondition(AutomationElement.AutomationIdProperty,"togEnableTun"),
            new PropertyCondition(AutomationElement.ClassNameProperty,"ToggleSwitch")));
        TogglePattern candidate=null;
        foreach(AutomationElement item in list){
            if(item.Current.ProcessId!=pid||!item.Current.IsEnabled)continue;
            object p;if(!item.TryGetCurrentPattern(TogglePattern.Pattern,out p))continue;
            if(item.Current.AutomationId=="togEnableTun")return (TogglePattern)p;
            // Avalonia builds without x:Name in the automation tree.
            var prev=TreeWalker.RawViewWalker.GetPreviousSibling(item);
            if(prev==null||prev.Current.ProcessId!=pid||
               !System.Text.RegularExpressions.Regex.IsMatch(prev.Current.Name??"",@"(?i)\bTUN\b"))continue;
            if(candidate!=null)return null;
            candidate=(TogglePattern)p;
        }
        return candidate;
    }
    static int Switch(string mode,uint pid,int before){
        var button=Find(pid);
        if(button==null)return Missing;
        var expected=before==On?ToggleState.On:ToggleState.Off;
        if(button.Current.ToggleState!=expected)return Changed;
        if(mode=="check")return before;
        uint current;
        if(State(out current)!=before||current!=pid||button.Current.ToggleState!=expected)return Changed;
        // After issuing Toggle the result can be ambiguous. Never retry it.
        try{return Apply(button,pid,mode);}
        catch{return Error;}
    }
    static int Apply(TogglePattern button,uint pid,string mode){
        uint current;
        button.Toggle();
        int wanted=mode=="on"?On:Off;
        int samples=0;
        for(int i=0;i<50;i++){
            Thread.Sleep(200);
            int state=State(out current);
            if(current!=pid)return Changed;
            if(state==wanted&&button.Current.ToggleState==(wanted==On?ToggleState.On:ToggleState.Off)){
                if(++samples>=2)return wanted;
            }else samples=0;
        }
        return Timeout;
    }
    static int Run(string[] args){
        if(args.Length!=1&&args.Length!=2)return Error;
        var mode=args[0];
        uint pid;
        var state=State(out pid);
        if(mode=="status"||state!=On&&state!=Off)return state;
        if(mode!="check"&&mode!="on"&&mode!="off")return Error;
        uint bound;
        if(args.Length==2&&(!uint.TryParse(args[1],out bound)||pid!=bound))return Changed;
        if((mode=="on"&&state==On)||(mode=="off"&&state==Off))return state;
        var admin=new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);
        int result;
        try{result=Switch(mode,pid,state);}
        catch(UnauthorizedAccessException){result=Denied;}
        catch(COMException){result=Denied;}
        if(result!=Missing&&result!=Denied||admin||args.Length!=1)return result;
        var info=new ProcessStartInfo(Process.GetCurrentProcess().MainModule.FileName,mode+" "+pid){
            UseShellExecute=true,Verb="runas",WindowStyle=ProcessWindowStyle.Hidden,WorkingDirectory=Environment.SystemDirectory};
        using(var child=Process.Start(info)){
            child.WaitForExit();return child.ExitCode;
        }
    }
    [MTAThread] static int Main(string[] args){
        try{return Run(args);}
        catch(System.ComponentModel.Win32Exception e){return e.NativeErrorCode==1223?Cancelled:Error;}
        catch{return Error;}
    }
}
