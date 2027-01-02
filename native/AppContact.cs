using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Recognise a double tap without taking the pointer away from the app.
// Scroll, pinch, long press and the separate edge targets retain their behaviour.
sealed partial class AppContact : ScreenInput {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,int type);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int process);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  static readonly int helper=System.Diagnostics.Process.GetCurrentProcess().Id;
  readonly int launcher;
  internal Action OnAppTap {get;set;}
  internal AppContact(int pid){launcher=pid;}
  internal bool Start(){
    try{Find();return Register(true,true);}catch{return false;}
  }
  internal void RefreshDisplays(){
    current=null;touchPair.Reset();mousePair.Reset();mouseDown=null;
    try{Find();}catch{screens.Clear();}
  }
  protected override void WndProc(ref Message m){
    if(m.Msg==0xfe)RefreshDisplays();
    try{base.WndProc(ref m);}catch{current=null;}
  }
  internal sealed class Tap {
    readonly int radius;
    readonly Point origin;
    readonly int started;
    bool cancelled;
    internal Tap(Point start,int tick,int threshold){origin=start;started=tick;radius=threshold;}
    internal bool Update(Point pt,int count,int tick){
      int x=pt.X-origin.X,y=pt.Y-origin.Y;
      if(count>1||unchecked((uint)(tick-started))>550||
         (count==1&&((long)x*x+(long)y*y>(long)radius*radius)))cancelled=true;
      return count==0&&!cancelled;
    }
  }
  internal sealed class DoubleTap {
    IntPtr window;
    Point first;
    int time;
    internal void Reset(){window=IntPtr.Zero;}
    internal bool Complete(IntPtr next,Point pt,int now,int radius){
      long x=(long)pt.X-first.X,y=(long)pt.Y-first.Y;
      if(next!=IntPtr.Zero&&next==window&&unchecked((uint)(now-time))<=SystemInformation.DoubleClickTime&&
         x*x+y*y<=(long)radius*radius){
        Reset();return true;
      }
      window=next;first=pt;time=now;return false;
    }
  }
  readonly DoubleTap touchPair=new DoubleTap(),mousePair=new DoubleTap();
  Tap mouseDown;
  Point mouseStart;
  IntPtr mouseTarget;
  protected override void MouseButtonsChanged(int buttons){
    if((buttons&~3)!=0){mouseDown=null;mousePair.Reset();return;}
    if(buttons==0&&mouseDown==null)return;
    var pt=Cursor.Position;
    int now=Environment.TickCount;
    if((buttons&1)!=0){
      mouseDown=null;
      if(!AppAt(pt,launcher,out mouseTarget)){mousePair.Reset();return;}
      mouseStart=pt;mouseDown=new Tap(pt,now,Math.Max(4,SystemInformation.DoubleClickSize.Width));
    }
    if(mouseDown==null)return;
    if((buttons&2)==0){mouseDown.Update(pt,1,now);return;}
    var down=mouseDown;mouseDown=null;
    IntPtr end;
    down.Update(pt,1,now);
    if(!down.Update(pt,0,now)||GetForegroundWindow()!=mouseTarget||!AppAt(pt,launcher,out end)||end!=mouseTarget){
      mousePair.Reset();return;
    }
    if(mousePair.Complete(mouseTarget,mouseStart,now,Math.Max(4,SystemInformation.DoubleClickSize.Width)))
      Reveal(Screen.FromPoint(pt).Bounds);
  }
  void Reveal(Rectangle b){
    Console.WriteLine("corner dock "+(b.Left+b.Width/2)+" "+(b.Top+b.Height/2));
  }
  ScreenSource current;
  Tap tap;
  IntPtr target;
  Point origin;
  internal static bool AppAt(Point pt,int shell,out IntPtr app){
    app=GetAncestor(WindowFromPoint(pt),2);
    int pid;
    return app!=IntPtr.Zero&&GetWindowThreadProcessId(app,out pid)!=0&&pid!=shell&&pid!=helper;
  }
  protected override void Emit(ScreenSource panel){
    int count=0;
    Point pt=Point.Empty;
    foreach(var p in panel.Contacts){
      if(p.Report!=0&&panel.Packet[0]!=p.Report)continue;
      if(panel.Values[p.Tip]==0)continue;
      if(++count==1)pt=panel.Position(p);else break;
    }
    int now=Environment.TickCount;
    if(current!=panel){
      if(count==0)return;
      current=panel;origin=pt;tap=null;
      if(count!=1||!panel.Bounds.Contains(pt)||!AppAt(pt,launcher,out target)){touchPair.Reset();return;}
      int radius=(int)Math.Max(12,GetDpiForWindow(target)*14/96);
      tap=new Tap(pt,now,radius);
    }
    if(count!=0){
      if(tap!=null)tap.Update(pt,count,now);
      return;
    }
    current=null;
    if(tap==null||!tap.Update(pt,0,now)||target!=GetForegroundWindow()){touchPair.Reset();return;}
    IntPtr end;
    if(!AppAt(origin,launcher,out end)||target!=end){touchPair.Reset();return;}
    if(OnAppTap!=null)OnAppTap();
    // IPC receives only the display centre, never touch coordinates or app content.
    if(touchPair.Complete(target,origin,now,(int)Math.Max(20,GetDpiForWindow(target)*28/96)))
      Reveal(panel.Bounds);
  }
}
