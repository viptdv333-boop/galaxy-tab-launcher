using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Threading;
using System.Text;
using System.Runtime.InteropServices;

// Keep all desktop changes tied to this launcher process. No registry or Explorer settings.
partial class TabletPanel {
  [StructLayout(LayoutKind.Sequential)] struct Rect{public int l,t,r,b;}
  [StructLayout(LayoutKind.Sequential)] struct Monitor{public int size; public Rect bounds, work; public uint flags;}
  [StructLayout(LayoutKind.Sequential)] struct Placement{public int length,flags,cmd,x1,y1,x2,y2; public Rect normal;}
  class Saved { public int pid; public Placement placement; }
  static Dictionary<IntPtr,Saved> changed=new Dictionary<IntPtr,Saved>();
  static HashSet<IntPtr> hidden=new HashSet<IntPtr>();
  static Dictionary<IntPtr,Monitor> areas=new Dictionary<IntPtr,Monitor>();
  static void Trace(string line){
    if(Environment.GetEnvironmentVariable("TABLET_PANEL_TRACE")!="1")return;
    try{System.IO.File.AppendAllText(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"display-check.log"),line+Environment.NewLine);}catch{}
  }
  static string SizeOf(Rect r){return r.l+","+r.t+".."+r.r+","+r.b;}
  static int traces;
  [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool SystemParametersInfo(uint action,uint param,ref Rect area,uint flags);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string caption);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int cmd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h,int cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder name,int length);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h,int flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr h,ref Monitor m);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h,ref Placement p);
  [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr h,ref Placement p);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int key,out Rect r,int size);
  static bool Owned(IntPtr h,int pid){
    int p;
    return IsWindow(h)&&GetWindowThreadProcessId(h,out p)!=0&&p==pid;
  }
  static IntPtr dock;
  static int launcher;
  static volatile bool touchTyping;
  static volatile bool pinnedDock,fullSplit;
  // A split group can use the strip reserved by our own panel. Do not
  // change the Windows work area for unrelated maximized applications.
  static int SplitBottom(int bottom,int edge,int limit,bool overlay){
    return overlay && bottom==edge?limit:Math.Min(bottom,overlay?limit:edge);
  }
  static Rect SplitArea(IntPtr display,Monitor m){
    var work=m.work;
    if(dock==IntPtr.Zero)return work;
    var edge=DockTop(display,m.bounds);
    work.b=SplitBottom(work.b,edge,m.bounds.b,fullSplit);
    return work;
  }
  // Report only changes, and identify the affected panel by its actual HWND.
  static IntPtr immersivePanel;
  static void ReportSplitDock(IntPtr fg){
    var panel=IntPtr.Zero;
    if(fullSplit&&fg!=IntPtr.Zero){
      if(!System.Threading.Monitor.TryEnter(modeGate))return;
      try{
        Pair pair;Trio trio;
        if((links.TryGetValue(fg,out pair)&&pair.Current())||
           (trios.TryGetValue(fg,out trio)&&trio.Ready()))
          panel=DisplayDock(MonitorFromWindow(fg,2));
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
    if(panel==immersivePanel)return;
    immersivePanel=panel;
    Console.WriteLine("corner splitdock "+panel.ToInt64());
  }
  static int refreshDock;
  static IntPtr firstArea;
  static int lastDockEdge=int.MinValue;
  static int AnchorDock(IntPtr h,Rect bounds){
    Rect panel;
    if(!GetWindowRect(h,out panel))return bounds.b;
    int height=panel.b-panel.t;
    if(height<=0||height>(bounds.b-bounds.t)/3)return bounds.b;
    int top=bounds.b-height;
    // A work-area change can move even a topmost toolbar into the work area.
    if(panel.t!=top||panel.l!=bounds.l)
      SetWindowPos(h,IntPtr.Zero,bounds.l,top,0,0,0x4015);
    return top;
  }
  // An overlay never reserves space, including while the user is touching it.
  internal static IntPtr DisplayDock(IntPtr display){
    if(MonitorFromWindow(dock,2)==display)return dock;
    IntPtr h=IntPtr.Zero;
    while((h=FindWindowEx(IntPtr.Zero,h,null,"DeX \u2022 \u041f\u0430\u043d\u0435\u043b\u044c"))!=IntPtr.Zero)
      if(Owned(h,launcher)&&MonitorFromWindow(h,2)==display)return h;
    return IntPtr.Zero;
  }
  static int DockTop(IntPtr display,Rect bounds){
    var h=DisplayDock(display);
    if(h==IntPtr.Zero)return bounds.b;
    int top=AnchorDock(h,bounds);
    return pinnedDock?top:bounds.b;
  }
  static void WithoutTray(){
    if(FindWindowEx(IntPtr.Zero,IntPtr.Zero,"Shell_TrayWnd",null)!=IntPtr.Zero)return;
    var display=MonitorFromWindow(dock,2);
    var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
    if(!GetMonitorInfo(display,ref m))return;
    int top=AnchorDock(dock,m.bounds);
    int edge=pinnedDock?top:m.bounds.b;
    bool initial=firstArea!=display;
    firstArea=display;
    // Release only a former taskbar reservation on handoff or our own edge.
    // Respect a later keyboard or third-party work area while it is present.
    if(m.work.b==edge){lastDockEdge=edge;return;}
    if(m.work.b<=m.work.t||m.bounds.b-m.work.b>(m.bounds.b-m.bounds.t)/6)return;
    if(!initial&&m.work.b!=lastDockEdge&&m.work.b!=m.bounds.b&&m.work.b!=top)return;
    var target=m.work;target.b=edge;
    if(SystemParametersInfo(47,0,ref target,0)){
      lastDockEdge=edge;
      Monitor prior;
      if(!areas.TryGetValue(display,out prior)||!prior.bounds.Equals(m.bounds))areas[display]=m;
    }
  }
  static void Panels(string cls,bool restore){
    IntPtr h=IntPtr.Zero;
    while((h=FindWindowEx(IntPtr.Zero,h,cls,null))!=IntPtr.Zero){
      if(restore){if(hidden.Contains(h))ShowWindowAsync(h,8);}
      else {
        if(IsWindowVisible(h)){hidden.Add(h);ShowWindowAsync(h,0);}
        // Remove only the taskbar's reserved edge; leave other app bars alone.
        var display=MonitorFromWindow(h,2);
        var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
        Rect tray;
        if(!GetMonitorInfo(display,ref m)||!GetWindowRect(h,out tray))continue;
        if(traces++<5)Trace("monitor "+SizeOf(m.bounds)+" work "+SizeOf(m.work)+" tray "+SizeOf(tray));
        var target=m.work;
        if(tray.r-tray.l>tray.b-tray.t){
          if(Math.Abs(m.work.b-tray.t)<3)target.b=m.bounds.b;
          else if(Math.Abs(m.work.t-tray.b)<3)target.t=m.bounds.t;
        }else{
          if(Math.Abs(m.work.r-tray.l)<3)target.r=m.bounds.r;
          else if(Math.Abs(m.work.l-tray.r)<3)target.l=m.bounds.l;
        }
        int dockTop=DockTop(display,m.bounds);
        if(!pinnedDock&&target.b==lastDockEdge)target.b=m.bounds.b;
        else if(pinnedDock&&target.b>=dockTop)target.b=dockTop;
        if(!target.Equals(m.work)){
          bool ok=SystemParametersInfo(47,0,ref target,0);
          if(ok)lastDockEdge=target.b;
          if(traces<5)Trace("set "+ok+" error "+Marshal.GetLastWin32Error());
          Monitor prior;
          if(ok&&(!areas.TryGetValue(display,out prior)||!prior.bounds.Equals(m.bounds)))areas[display]=m;
        }
      }
    }
  }
  static bool Fits(Rect a,Rect b){return Math.Abs(a.l-b.l)<=1&&Math.Abs(a.t-b.t)<=1&&Math.Abs(a.r-b.r)<=1&&Math.Abs(a.b-b.b)<=1;}
  static readonly Dictionary<IntPtr,int> floating=new Dictionary<IntPtr,int>();
  static readonly object modeGate=new object();
  static bool Remember(IntPtr h,int pid){
    if(changed.ContainsKey(h)&&changed[h].pid==pid)return true;
    var p=new Placement{length=Marshal.SizeOf(typeof(Placement))};
    if(!GetWindowPlacement(h,ref p))return false;
    changed[h]=new Saved{pid=pid,placement=p};
    return true;
  }
  [DllImport("user32.dll",EntryPoint="PostMessageW")]static extern bool PostBack(IntPtr w,int message,IntPtr from,IntPtr command);
  static bool SideBack(string id){
    IntPtr h;
    if(SideEdge.BackLevel==0||!Candidate(id,out h)||IsIconic(h)||GetForegroundWindow()!=h)return false;
    if(DismissGpd()||DismissPaneMenu())return true;
    return GetForegroundWindow()==h&&PostBack(h,0x0319,h,new IntPtr(1<<16));
  }
  static bool Candidate(string id,out IntPtr h){
    h=IntPtr.Zero;
    var parts=id.Split('-');int pid;long handle;
    if(parts.Length!=2||!long.TryParse(parts[0],out handle)||!int.TryParse(parts[1],out pid)||pid==launcher)return false;
    h=new IntPtr(handle);
    if(!Owned(h,pid)||!IsWindowVisible(h)||GetWindow(h,4)!=IntPtr.Zero||
       (GetWindowLong(h,-20)&0x80)!=0||(GetWindowLong(h,-16)&0x50000)!=0x50000)return false;
    var cls=new StringBuilder(200);GetClassName(h,cls,200);
    return cls.ToString()!="#32770"&&cls.ToString()!="Progman"&&cls.ToString()!="WorkerW";
  }
  static bool Position(IntPtr h,Rect target,bool full){
    int pid;
    if(GetWindowThreadProcessId(h,out pid)==0||!Remember(h,pid))return false;
    if(full){
      Popup p;
      bool fromDesk=popups.TryGetValue(h,out p)&&p.desk&&p.pid==pid;
      var placement=fromDesk?(p.fullscreen??new DeskPlacement(p)):null;
      if((!IsZoomed(h)||IsIconic(h))&&!ShowWindowAsync(h,3))return false;
      if(fromDesk){
        p.ResetOpacity();p.fullscreen=placement;
        p.waitingForZoom=IsZoomed(h)?0:DateTime.UtcNow.AddMilliseconds(850).Ticks;
      }else EndPopup(h);
      floating.Remove(h);
      return true;
    }
    floating[h]=pid;
    for(int step=0;step<2&&(IsIconic(h)||IsZoomed(h));step++){
      ShowWindowAsync(h,9);
      for(int i=0;i<18&&(IsIconic(h)||IsZoomed(h));i++)Thread.Sleep(12);
    }
    if(IsIconic(h)||IsZoomed(h)||!Owned(h,pid)){floating.Remove(h);return false;}
    Rect win,frame;
    if(!GetWindowRect(h,out win))return false;
    if(DwmGetWindowAttribute(h,9,out frame,16)!=0)frame=win;
    int x=target.l+win.l-frame.l,y=target.t+win.t-frame.t;
    return SetWindowPos(h,IntPtr.Zero,x,y,target.r+win.r-frame.r-x,target.b+win.b-frame.b-y,0x4014);
  }
  static string Front(string bar){
    long value;int pid;IntPtr check;
    if(!long.TryParse(bar,out value)||!Owned(new IntPtr(value),launcher))return "null";
    IntPtr h=GetForegroundWindow();
    if(GetWindowThreadProcessId(h,out pid)==0||IsIconic(h)||MonitorFromWindow(h,2)!=MonitorFromWindow(new IntPtr(value),2))return "null";
    string id=h.ToInt64()+"-"+pid;
    return Candidate(id,out check)?"\""+id+"\"":"null";
  }
  internal static bool Layout(string command){
    lock(modeGate){
      var parts=command.Split(':');IntPtr h,other=IntPtr.Zero;
      if(parts.Length<3||!Candidate(parts[2],out h))return false;
      if(parts[1]=="resume")return ResumeSplit(parts,h);
      if(parts[1]=="third")return Third(parts,h);
      if(parts[1]=="trio")return RestoreTrio(parts,h);
      if(parts[1]=="minimize"){
        long panel;
        if(parts.Length!=4||!long.TryParse(parts[3],out panel)||!Owned(new IntPtr(panel),launcher)||
           MonitorFromWindow(h,2)!=MonitorFromWindow(new IntPtr(panel),2))return false;
        if(IsIconic(h)||!IsWindowEnabled(h)||(GetWindowLong(h,-16)&0x20000)==0)return false;
        // A late tap must not minimize a different application or a background window.
        return GetForegroundWindow()==h&&ShowWindowAsync(h,6);
      }
      bool drop=parts[1]=="drop";
      if(drop){
        if(parts.Length!=5||!Candidate(parts[3],out other)||IsIconic(h))return false;
        var front=GetForegroundWindow();
        if(front!=h&&front!=other)return false;
        if(parts[4]!="popup"&&(h==other||Array.IndexOf(new[]{"left","right","top","bottom"},parts[4])<0))return false;
      }
      if(parts[1]=="undesk"){
        Popup prev;
        if(popups.TryGetValue(h,out prev)){
          if(prev.fullscreen!=null)EndPopup(h);
          else{prev.desk=false;prev.lastDesk=null;prev.restore=System.Drawing.Rectangle.Empty;}
        }
        return true;
      }
      bool desk=parts[1]=="desk"||parts[1]=="deskfront";
      bool fromHeader=parts[1]=="deskpull";
      if(fromHeader&&(GetForegroundWindow()!=h||IsIconic(h)||links.ContainsKey(h)||trios.ContainsKey(h)))return false;
      bool captioned=desk||fromHeader||parts[1]=="deskpopup";
      int slot=0;
      if(desk){
        if(parts.Length!=4||!int.TryParse(parts[3],out slot)||slot<0||slot>4095)return false;
        if(parts[1]=="deskfront"&&GetForegroundWindow()!=h)return false;
        if(links.ContainsKey(h)||trios.ContainsKey(h))return true;
        Popup current;
        if(popups.TryGetValue(h,out current)&&current.Alive()){
          if(!current.desk){
            current.desk=true;Console.WriteLine("corner bubble "+parts[2]);
          }
          return true;
        }
        if(IsIconic(h))return false;
      }
      bool split=parts[1]=="split";
      int portion=500;
      if(split){
        if((parts.Length!=4&&parts.Length!=6)||!Candidate(parts[3],out other)||h==other)return false;
        if(parts.Length==6&&((parts[4]!="x"&&parts[4]!="y")||!int.TryParse(parts[5],out portion)||(portion!=100&&portion!=900&&(portion<220||portion>780))))return false;
      }
      if(!split&&!drop&&!captioned&&parts[1]!="popup"&&parts[1]!="full")return false;
      var monitor=MonitorFromWindow(h,2);
      var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
      if(!GetMonitorInfo(monitor,ref m))return false;
      if(split)return StartPair(h,other,SplitArea(monitor,m),parts.Length==6?parts[4]:null,portion);
      var a=m.work;
      if(dock!=IntPtr.Zero)a.b=Math.Min(a.b,DockTop(monitor,m.bounds));
      int width=a.r-a.l,height=a.b-a.t;
      if(drop){
        string side=parts[4];
        if(side!="popup"){
          bool leading=side=="left"||side=="top";
          return StartPair(leading?other:h,leading?h:other,SplitArea(monitor,m),side=="left"||side=="right"?"x":"y",500);
        }
        h=other;
      }
      ForgetPair(h);
      if(parts[1]=="full")return Position(h,a,true);
      Popup previous;
      var prior=System.Drawing.Rectangle.Empty;
      Rect saved;
      if(captioned&&popups.TryGetValue(h,out previous)&&previous.fullscreen!=null&&previous.Alive()&&
         previous.fullscreen.Read(Box(a),Math.Max(1,GetDpiForWindow(h)/96.0),out saved,out prior)){
        a=saved;
      }else if(desk){
        // Stagger the initial positions so that a header is always reachable behind the next window.
        int cell=slot%4;
        int x=width*(6+cell*10)/100,y=Math.Min(height*27/100,Math.Max((int)Math.Ceiling(70*GetDpiForWindow(h)/96.0),height*(10+cell*5)/100));
        a.l+=x;a.t+=y;a.r=a.l+width*58/100;a.b=a.t+height*69/100;
      }else{
        a.l+=width/5;a.r-=width/5;a.t+=height/8;a.b-=height/8;
      }
      if(!Position(h,a,false))return false;
      BeginPopup(h);
      var active=popups[h];active.desk=captioned;active.restore=prior;active.fullscreen=null;active.waitingForZoom=0;active.lastDesk=null;
      if(captioned)Console.WriteLine("corner bubble "+h.ToInt64()+"-"+active.pid);
      return true;
    }
  }
  static bool Fill(IntPtr h,int owner,bool first){
    int pid;
    if(h==IntPtr.Zero||GetWindowThreadProcessId(h,out pid)==0||pid==owner||IsIconic(h)||
      !IsWindowVisible(h)||GetWindow(h,4)!=IntPtr.Zero||(GetWindowLong(h,-20)&0x80)!=0)return true;
    int style=GetWindowLong(h,-16);
    if(first)Trace("style "+style.ToString("X"));
    if((style&0x50000)!=0x50000)return true; // normal resizable main windows only
    var cls=new StringBuilder(200);GetClassName(h,cls,200);
    if(cls.ToString()=="#32770"||cls.ToString()=="Progman"||cls.ToString()=="WorkerW")return true;
    var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
    Rect win,frame;
    if(!GetMonitorInfo(MonitorFromWindow(h,2),ref m)||!GetWindowRect(h,out win))return true;
    if(DwmGetWindowAttribute(h,9,out frame,16)!=0)frame=win;
    Rect screen=m.work;
    screen.b=Math.Min(screen.b,DockTop(MonitorFromWindow(h,2),m.bounds));
    Trace("active "+SizeOf(frame)+" rect "+SizeOf(win)+" work "+SizeOf(m.work)+" screen "+SizeOf(screen));
    if(Fits(frame,screen))return true;
    int activePid;
    if(floating.TryGetValue(h,out activePid)&&activePid==pid)return true;
    if(!Remember(h,pid))return true;
    if(first&&!IsZoomed(h)){ShowWindowAsync(h,3);return false;}
    int x=screen.l+win.l-frame.l,y=screen.t+win.t-frame.t;
    SetWindowPos(h,IntPtr.Zero,x,y,screen.r+win.r-frame.r-x,screen.b+win.b-frame.b-y,0x4014);
    return false;
  }
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]
  static extern bool SendNotifyMessage(IntPtr hwnd,uint msg,IntPtr wParam,IntPtr lParam);
  static void Restore(){
    // Restore Explorer before waiting on unrelated application windows.
    Panels("Shell_TrayWnd",true);Panels("Shell_SecondaryTrayWnd",true);
    bool adjusted=false;
    foreach(var entry in areas){
      var now=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
      var work=entry.Value.work;
      if(GetMonitorInfo(entry.Key,ref now)&&now.bounds.Equals(entry.Value.bounds)&&!now.work.Equals(work))
        adjusted|=SystemParametersInfo(47,0,ref work,0);
    }
    // WM_SETTINGCHANGE without waiting for every window to respond.
    if(adjusted)SendNotifyMessage(new IntPtr(0xffff),0x001a,new IntPtr(47),IntPtr.Zero);
    lock(modeGate)foreach(var h in new List<IntPtr>(popups.Keys))EndPopup(h);
    lock(modeGate)foreach(var pair in changed){
      var h=pair.Key;var saved=pair.Value;
      if(!Owned(h,saved.pid)||IsIconic(h)||!IsWindowVisible(h))continue;
      var p=saved.placement;p.flags|=4; // asynchronous restore
      SetWindowPlacement(h,ref p);
    }
  }
  // Run window layout and system queries in the existing helper. Window activation still
  // runs from a foreground user's direct action in the standalone helper.
  static void ReadRequests(){
    // Match DWM frame bounds and the edge thread even at 200% display scale.
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    try{
      string line;
      while((line=Console.ReadLine())!=null){
        var parts=line.Split(' ');
        int sequence;
        if(parts.Length!=2||!int.TryParse(parts[0],out sequence))continue;
        var prefix="reply "+sequence+" ";
        try{
          if(parts[1].StartsWith("layout:"))Console.WriteLine(prefix+(Layout(parts[1])?"true":"false"));
          else if(parts[1]=="taskbar:0"||parts[1]=="taskbar:1"){
            bool pinned=parts[1]=="taskbar:1";
            if(pinned!=pinnedDock){pinnedDock=pinned;Interlocked.Exchange(ref refreshDock,1);}
            Console.WriteLine(prefix+"true");
          }
          else if(parts[1]=="poptheme:light"||parts[1]=="poptheme:dark"){
            lightPopup=TouchEdge.Light=parts[1]=="poptheme:light";Console.WriteLine(prefix+"true");
          }
          else if(parts[1].StartsWith("bubble:"))Console.WriteLine(prefix+(SetPopupIcon(parts[1])?"true":"false"));
          else if(parts[1].StartsWith("navback:")){
            int level;
            bool valid=int.TryParse(parts[1].Substring(8),out level)&&level>=0&&level<=4;
            if(valid)SideEdge.BackLevel=level;
            Console.WriteLine(prefix+(valid?"true":"false"));
          }
          else if(parts[1].StartsWith("sideback:"))Console.WriteLine(prefix+(SideBack(parts[1].Substring(9))?"true":"false"));
          else if(parts[1]=="fullsplit:1"||parts[1]=="fullsplit:0"){
            fullSplit=parts[1]=="fullsplit:1";Console.WriteLine(prefix+"true");
          }
          else if(parts[1]=="multisides:1"||parts[1]=="multisides:0"){
            SideEdge.SplitEnabled=parts[1]=="multisides:1";Console.WriteLine(prefix+"true");
          }
          else if(parts[1].StartsWith("multicorner:")){
            Console.WriteLine(prefix+(TouchEdge.ConfigureCorner(parts[1])?"true":"false"));
          }
          else if(parts[1].StartsWith("headerdelay:")){
            int delay;bool valid=int.TryParse(parts[1].Substring(12),out delay)&&delay>=200&&delay<=5000;
            if(valid)TouchEdge.HeaderDelay=delay;
            Console.WriteLine(prefix+(valid?"true":"false"));
          }
          else if(parts[1]=="multiheader:1"||parts[1]=="multiheader:0"){
            TouchEdge.Header=parts[1]=="multiheader:1";Console.WriteLine(prefix+"true");
          }
          else if(parts[1]=="multimenu:1"||parts[1]=="multimenu:0"){
            TouchEdge.HeaderMenu=parts[1]=="multimenu:1";Console.WriteLine(prefix+"true");
          }
          else if(parts[1]=="gpd:back")Console.WriteLine(prefix+(DismissGpd()||DismissPaneMenu()?"true":"false"));
          else if(parts[1]=="typing:0"||parts[1]=="typing:1"){
            touchTyping=parts[1]=="typing:1";Console.WriteLine(prefix+"true");
          }
          else if(parts[1].StartsWith("side:"))Console.WriteLine(prefix+(SideEdge.Configure(parts[1])?"true":"false"));
          else if(parts[1].StartsWith("partner:"))Console.WriteLine(prefix+SplitPartner(parts[1].Substring(8)));
          else if(parts[1].StartsWith("front:"))Console.WriteLine(prefix+Front(parts[1].Substring(6)));
          else if(parts[1].StartsWith("homefront:")){
            long id;IntPtr front=GetForegroundWindow();
            bool ok=long.TryParse(parts[1].Substring(10),out id)&&front!=IntPtr.Zero&&front.ToInt64()==id&&Owned(front,launcher);
            Console.WriteLine(prefix+(ok?"true":"false"));
          }
          else if(parts[1]=="splits")Console.WriteLine(prefix+SplitGroups());
          else if(parts[1]=="list")
            WindowSwitch.Run(new[]{"list",launcher.ToString()},json=>Console.WriteLine(prefix+json));
          else if(parts[1]=="state")Console.WriteLine(prefix+OsInterop.GetState());
        }catch{Console.WriteLine(prefix+"null");}
      }
    }catch(System.IO.IOException){}
  }
  static int Main(string[] args){
    int pid; long d,b;
    if(args.Length!=3||!int.TryParse(args[0],out pid)||!long.TryParse(args[1],out d)||!long.TryParse(args[2],out b))return 2;
    IntPtr desktop=new IntPtr(d),bar=new IntPtr(b);
    dock=bar;launcher=pid;
    if(!Owned(desktop,pid)||!Owned(bar,pid))return 3;
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    using(var owner=Process.GetProcessById(pid))
    using(var gate=new Mutex(false,@"Local\TabletPanel.GalaxyLauncher")){
      try{if(!gate.WaitOne(4000))return 4;}catch(AbandonedMutexException){}
      try{
        // A GUI helper has redirected streams and no console code page.
        Console.SetOut(new System.IO.StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true});
        Console.SetIn(new System.IO.StreamReader(Console.OpenStandardInput(),Encoding.UTF8));
        TouchEdge.DockWindow=bar;
        TouchEdge.Run(pid,null,delegate{SyncFullMenu();SyncSplit();SideEdge.Sync(pid,desktop,bar);SyncPopups(desktop,bar);});
        new Thread(ReadRequests){IsBackground=true}.Start();
        IntPtr last=IntPtr.Zero; int attempts=0;
        int poll=0;int previousMode=-1;
        while(!owner.HasExited&&Owned(desktop,pid)&&Owned(bar,pid)){
          var fg=GetForegroundWindow();
          int currentPid;
          if(fg!=IntPtr.Zero&&GetWindowThreadProcessId(fg,out currentPid)!=0){
            int mode=fg==desktop?1:currentPid==pid?previousMode:0;
            if(previousMode!=mode){
              previousMode=mode;
              Console.WriteLine("corner dockmode "+mode);
            }
          }
          ReportSplitDock(fg);
          SyncGpd(fg,last!=fg||poll%3==0);
          bool resized=Interlocked.Exchange(ref refreshDock,0)!=0;
          if(resized)attempts=0;
          if(resized||last!=fg||poll++%4==0){
            WithoutTray();
            Panels("Shell_TrayWnd",false);Panels("Shell_SecondaryTrayWnd",false);
          }
          if(last!=fg){
            last=fg;attempts=0;
            int active;
            if(fg!=IntPtr.Zero&&GetWindowThreadProcessId(fg,out active)!=0&&active!=pid)
              try{Console.WriteLine(fg.ToInt64()+"-"+active);}catch(System.IO.IOException){}
          }
          if(touchTyping){
            string edit=TouchEdit.Poll(fg,pid)??TouchEdit.WebResult();
            if(edit!=null)Console.WriteLine("corner keyboard "+edit);
          }
          if(attempts<4&&System.Threading.Monitor.TryEnter(modeGate)){
            try{if(Fill(fg,pid,attempts++==0))attempts=4;}
            finally{System.Threading.Monitor.Exit(modeGate);}
          }
          if(owner.WaitForExit(attempts<4?48:120))break;
        }
      }finally{
        try{Restore();}
        finally{try{ReleaseGpd();}finally{gate.ReleaseMutex();}}
      }
    }
    return 0;
  }
}
