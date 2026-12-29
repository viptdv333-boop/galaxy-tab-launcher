using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Recognise a single tap without taking the pointer away from the app.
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
    try{Find();return Register(true);}catch{return false;}
  }
  internal void RefreshDisplays(){
    current=null;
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
      if(count!=1||!panel.Bounds.Contains(pt)||!AppAt(pt,launcher,out target))return;
      int radius=(int)Math.Max(12,GetDpiForWindow(target)*14/96);
      tap=new Tap(pt,now,radius);
    }
    if(count!=0){
      if(tap!=null)tap.Update(pt,count,now);
      return;
    }
    current=null;
    if(tap==null||!tap.Update(pt,0,now)||target!=GetForegroundWindow())return;
    IntPtr end;
    if(!AppAt(origin,launcher,out end)||target!=end)return;
    if(OnAppTap!=null)OnAppTap();
    // IPC receives only the display centre, never touch coordinates or app content.
    Rectangle b=panel.Bounds;
    Console.WriteLine("corner dock "+(b.Left+b.Width/2)+" "+(b.Top+b.Height/2));
  }
}
