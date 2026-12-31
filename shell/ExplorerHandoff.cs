using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

// A single Explorer shell in the caller's desktop. No process-name shutdown,
// no forced flag, no attempt to disable Windows shell recovery.
internal sealed class ExplorerHandoff : IDisposable {
    [StructLayout(LayoutKind.Sequential)] struct Identity {
        internal uint pid,lo,hi;
        internal bool Same(Identity other){return pid==other.pid && lo==other.lo && hi==other.hi;}
    }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Entry {
        internal Identity id;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=256)]internal string name;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=64)]internal string service;
        internal uint kind,state,session;
        internal int restartable;
    }
    [StructLayout(LayoutKind.Sequential)] struct IO {
        internal ulong reads,writes,other,bytesRead,bytesWritten,extra;
    }
    [DllImport("kernel32.dll")]static extern bool GetProcessIoCounters(IntPtr process,out IO stats);
    [DllImport("user32.dll")]static extern IntPtr GetShellWindow();
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string cls,string title);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("user32.dll")]static extern bool IsHungAppWindow(IntPtr hwnd);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr hwnd,uint msg,IntPtr first,IntPtr second,uint flags,uint ms,out IntPtr result);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr hwnd,StringBuilder cls,int size);
    delegate bool Visit(IntPtr hwnd,IntPtr unused);
    [DllImport("user32.dll")]static extern bool EnumWindows(Visit visit,IntPtr unused);
    [DllImport("rstrtmgr.dll",CharSet=CharSet.Unicode)]static extern int RmStartSession(out uint session,uint flags,StringBuilder key);
    [DllImport("rstrtmgr.dll")]static extern int RmRegisterResources(uint session,uint files,IntPtr names,uint apps,[In] Identity[] ids,uint services,IntPtr serviceNames);
    [DllImport("rstrtmgr.dll")]static extern int RmGetList(uint session,out uint needed,ref uint count,[In,Out] Entry[] apps,out uint reason);
    [DllImport("rstrtmgr.dll")]static extern int RmCancelCurrentTask(uint session);
    [DllImport("rstrtmgr.dll")]static extern int RmShutdown(uint session,uint flags,IntPtr progress);
    [DllImport("rstrtmgr.dll")]static extern int RmRestart(uint session,uint flags,IntPtr progress);
    [DllImport("rstrtmgr.dll")]static extern int RmEndSession(uint session);
    const string Busy="Проводник продолжает активно читать или записывать данные. Дождитесь окончания операции и повторите переход.";
    const string Refused="Windows не подтвердила безопасное переключение. Переход отменён.";
    Process shell;
    uint session;
    Identity id;
    bool registered,attempted;
    static uint Owner(IntPtr h){
        uint pid;
        return h!=IntPtr.Zero && GetWindowThreadProcessId(h,out pid)!=0 ? pid : 0;
    }
    [DllImport("dwmapi.dll")]static extern int DwmGetWindowAttribute(IntPtr hwnd,int attr,out int status,int size);
    static bool FolderOrTransfer(string cls){
        return cls=="CabinetWClass"||cls=="ExploreWClass"||cls=="OperationStatusWindow";
    }
    static void Require(bool ok,string check){
        if(!ok){GalaxyShell.Log("Handoff refused: "+check);throw new InvalidOperationException(Refused);}
    }
    internal static bool Blocks(string cls,bool visible){
        if(FolderOrTransfer(cls))return true;
        switch(cls){
            case "ThumbnailDeviceHelperWnd":case "DummyDWMListenerWindow":case "Shell_TrayWnd":case "Shell_SecondaryTrayWnd":case "Progman":case "WorkerW":
            case "tooltips_class32":case "Shell_TrayWndNotificationArea":case "NotifyIconOverflowWindow":
            case "TopLevelWindowForOverflowXamlIsland":case "XamlExplorerHostIslandWindow":return false;
            default:return visible;
        }
    }
    void Idle(){
        IntPtr taskbar=FindWindow("Shell_TrayWnd",null);
        Require(!shell.HasExited && Owner(GetShellWindow())==id.pid && Owner(taskbar)==id.pid,"shell changed");
        IntPtr response;
        if(IsHungAppWindow(taskbar)||SendMessageTimeout(taskbar,0,IntPtr.Zero,IntPtr.Zero,0x22,500,out response)==IntPtr.Zero)throw new InvalidOperationException("Панель задач Windows не отвечает. Повторите переход чуть позже.");
        string block=null;
        bool ok=EnumWindows(delegate(IntPtr h,IntPtr unused){
            bool mine=Owner(h)==id.pid;
            var cls=new StringBuilder(256);
            if(GetClassName(h,cls,256)==0){if(!mine)return true;block="unknown";return false;}
            string type=cls.ToString();
            // Folders opened without the Explorer desktop can belong to a separate process.
            if(!mine&&!FolderOrTransfer(type))return true;
            if(!Blocks(type,IsWindowVisible(h)))return true;
            // Explorer retains the closed share picker as a shell-cloaked frame.
            // Never ignore a folder, a transfer dialog, or an active picker.
            int cloak;
            if(mine && type=="ApplicationFrameWindow" &&
                DwmGetWindowAttribute(h,14,out cloak,4)==0 && cloak==2)return true;
            block=type;return false;
        },IntPtr.Zero);
        if(!ok||block!=null){
            GalaxyShell.Log("Explorer busy "+block);
            if(block=="OperationStatusWindow")
                throw new InvalidOperationException("Проводник выполняет файловую операцию. Дождитесь её завершения.");
            if(block=="CabinetWClass"||block=="ExploreWClass")
                throw new InvalidOperationException("Открыто окно папки. Закройте окна Проводника, включая свёрнутые, и повторите переход.");
            throw new InvalidOperationException("Не удалось подтвердить готовность Проводника. Проверьте, нет ли открытого диалога Windows.");
        }
    }
    // IO counters include icon loading and background reads. A single spike
    // starts a bounded recheck. Require two quiet samples after any spike.
    internal static bool WaitForQuiet(Func<bool> busySample){
        int quiet=0;
        for(int i=0;i<7;i++){
            if(busySample())quiet=0;
            else if(i==0||++quiet==2)return true;
        }
        return false;
    }
    internal static bool HeavyIO(ulong read,ulong written,ulong writes){
        return read>524288 || written>131072 || writes>100;
    }
    void CheckIO(){
        Idle();
        IO a;
        Require(GetProcessIoCounters(shell.Handle,out a),"IO");
        int samples=0,spikes=0;
        bool quiet=WaitForQuiet(delegate{
            Thread.Sleep(320);
            Idle(); // A real file operation or folder always cancels immediately.
            IO b;
            Require(GetProcessIoCounters(shell.Handle,out b),"IO");
            bool busy=HeavyIO(b.bytesRead-a.bytesRead,b.bytesWritten-a.bytesWritten,b.writes-a.writes);
            a=b;
            samples++;
            if(busy)spikes++;
            return busy;
        });
        if(spikes!=0)GalaxyShell.Log("Explorer IO samples="+samples+" spikes="+spikes+" quiet="+quiet);
        if(!quiet)throw new InvalidOperationException(Busy);
    }
    void CheckList(){
        uint needed,reason,count=2;
        var list=new Entry[2];
        int rc=RmGetList(session,out needed,ref count,list,out reason);
        var e=list[0];
        GalaxyShell.Log("Explorer check rc="+rc+" count="+count+" reason="+reason+" type="+e.kind+" restartable="+e.restartable);
        Require(rc==0 && reason==0 && count==1 && e.id.Same(id) && e.kind==4 && e.restartable!=0 && e.session==shell.SessionId,"unexpected restart list");
    }
    internal void Prepare(bool registerForRestart=true){
        id.pid=Owner(GetShellWindow());
        Require(id.pid!=0,"missing desktop");
        shell=Process.GetProcessById((int)id.pid);
        Require(shell.SessionId==Process.GetCurrentProcess().SessionId && String.Equals(shell.MainModule.FileName,
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),StringComparison.OrdinalIgnoreCase),"desktop owner");
        long time=shell.StartTime.ToUniversalTime().ToFileTimeUtc();
        id.lo=(uint)time;id.hi=(uint)(time>>32);
        CheckIO();
        if(!registerForRestart)return;
        Require(RmStartSession(out session,0,new StringBuilder(33))==0,"new session");
        registered=true;
        Require(RmRegisterResources(session,0,IntPtr.Zero,1,new[]{id},0,IntPtr.Zero)==0,"register desktop");
        CheckList();
    }
    // Cancellation is cooperative. Keep the session alive until both calls finish,
    // so a late timer cannot cancel the recovery restart or a subsequent switch.
    internal static int RequestShutdown(Func<int> shutdown,Action cancel,int delay){
        using(var drained=new ManualResetEvent(false)){
            var timer=new Timer(delegate(object state){
                try{cancel();}catch(Exception e){GalaxyShell.Log("Cancel failed "+e.GetType().Name);}
            },null,delay,Timeout.Infinite);
            try{return shutdown();}
            finally{if(timer.Dispose(drained))drained.WaitOne();}
        }
    }
    internal void TakeOver(Process tablet,Func<bool> stillIdle=null){
        CheckList();
        CheckIO();
        Require(!tablet.HasExited,"launcher exited");
        if(stillIdle!=null&&!stillIdle())throw new InvalidOperationException("Settings reopened");
        attempted=true;
        int rc=RequestShutdown(
            ()=>RmShutdown(session,0x10,IntPtr.Zero), // RmShutdownOnlyRegistered
            ()=>GalaxyShell.Log("Explorer exit cancellation requested rc="+RmCancelCurrentTask(session)),
            8000);
        GalaxyShell.Log("Explorer requested exit rc="+rc);
        Require(rc==0 && shell.WaitForExit(4000),"shell refused");
        Thread.Sleep(600);
        Require(GetShellWindow()==IntPtr.Zero && FindWindow("Shell_TrayWnd",null)==IntPtr.Zero,"Explorer returned");
        GalaxyShell.Log("Handoff complete, Explorer desktop absent");
    }
    public void Dispose(){
        if(registered){
            try{
                if(attempted && GetShellWindow()==IntPtr.Zero){
                    int rc=RmRestart(session,0,IntPtr.Zero);
                    GalaxyShell.Log("Restore Explorer rc="+rc);
                    for(int i=0;i<40&&GetShellWindow()==IntPtr.Zero;i++)Thread.Sleep(125);
                }
            }finally{RmEndSession(session);registered=false;}
        }
        if(shell!=null)shell.Dispose();
    }
}