using System;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using System.Text;

// Companion to the Windows 11 flyout. Never modifies Explorer or shell data.
sealed class QuickReturn : ApplicationContext {
  [StructLayout(LayoutKind.Sequential)]struct Rect{public int left,top,right,bottom;}
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string cls,string title);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Point pt);
  [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
  [DllImport("user32.dll")]static extern uint GetDpiForWindow(IntPtr hwnd);
  [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr hwnd,out Rect rect);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int size);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr hwnd,StringBuilder text,int size);
  [DllImport("dwmapi.dll")]static extern int DwmGetWindowAttribute(IntPtr hwnd,int attr,out int cloaked,int size);
  readonly Timer timer=new Timer{Interval=145};
  readonly System.Threading.EventWaitHandle exit;
  readonly AndroidSwitch button;
  IntPtr trusted=IntPtr.Zero;
  bool aside;
  int shown;
  readonly bool diagnostics;
  string last;
  void State(string state){
    if(last==state)return;
    last=state;
    if(!diagnostics)return;
    try{File.AppendAllText(Path.Combine(Application.StartupPath,"quick-check.log"),state+Environment.NewLine);}catch{}
  }
  public QuickReturn(System.Threading.EventWaitHandle signal,bool trace){
    diagnostics=trace;
    exit=signal;
    button=new AndroidSwitch(true);
    button.FormClosed+=delegate{ExitThread();};
    timer.Tick+=Tick;timer.Start();
    State("waiting");
  }
  internal static Point Placement(Rectangle work,Rectangle rect,double scale,Size size,bool beside){
    int inset=(int)Math.Round(12*scale),panel=(int)Math.Round(360*scale);
    int center=rect.Right-inset-panel/2;
    if(rect.Width>=panel-4*scale&&rect.Width<=panel+100*scale)center=rect.Left+rect.Width/2;
    int bottom=Math.Min(work.Bottom-inset,rect.Bottom);
    int top=bottom-(int)Math.Round(24*scale)-size.Height/2;
    int left=beside?center-panel/2-size.Width-(int)(6*scale):center-size.Width/2;
    return new Point(Math.Max(work.Left,Math.Min(work.Right-size.Width,left)),Math.Max(work.Top,Math.Min(top,work.Bottom-size.Height)));
  }
  bool ShellPanel(IntPtr hwnd){
    if(hwnd==IntPtr.Zero||!IsWindowVisible(hwnd))return false;
    int cloaked;if(DwmGetWindowAttribute(hwnd,14,out cloaked,4)==0&&cloaked!=0)return false;
    if(hwnd!=trusted){
      int pid;GetWindowThreadProcessId(hwnd,out pid);
      using(var p=Process.GetProcessById(pid)){
        if(p.ProcessName!="ShellHost"&&p.ProcessName!="ShellExperienceHost")return false;
      }
      trusted=hwnd;
    }
    var title=new StringBuilder(160);GetWindowText(hwnd,title,160);
    string s=title.ToString().ToLowerInvariant();
    return !(s.Contains("mixer")||s.Contains("микшер")||s.Contains("cast")||s.Contains("транслир"));
  }
  void HideButton(){
    if(button.Visible&&!button.Pressing)button.Hide();
    aside=false;shown=0;
  }
  void Tick(object sender,EventArgs args){
    try{
      if(exit.WaitOne(0)){ExitThread();return;}
      if(button.Pressing)return;
      var fg=GetForegroundWindow();
      var hwnd=FindWindow("ControlCenterWindow",null);
      if(hwnd!=fg){
        var cls=new StringBuilder(80);
        GetClassName(fg,cls,80);
        if(cls.ToString()=="ControlCenterWindow")hwnd=fg;
        else if(fg!=button.Handle){HideButton();State(hwnd==IntPtr.Zero?"idle":"detected");return;}
      }
      if(!ShellPanel(hwnd)){HideButton();return;}
      Rect r;if(!GetWindowRect(hwnd,out r)){HideButton();return;}
      var rect=Rectangle.FromLTRB(r.left,r.top,r.right,r.bottom);
      var scale=Math.Max(1,GetDpiForWindow(hwnd)/96.0);
      if(rect.Width<310*scale||rect.Height<255*scale){HideButton();return;}
      var work=Screen.FromHandle(hwnd).WorkingArea;
      button.FitPanel(scale);
      var point=Placement(work,rect,scale,button.Size,aside);
      if(button.Location!=point)button.Location=point;
      if(!button.Visible){button.Show();button.TopMost=true;}
      if(++shown>=3){
        var hit=WindowFromPoint(new Point(button.Left+button.Width/2,button.Top+button.Height/2));
        if(hit!=button.Handle&&!aside){
          aside=true;shown=0;
          button.Location=Placement(work,rect,scale,button.Size,true);
        }
        State("flyout "+rect+" work "+work+" button "+button.Bounds+" reachable="+(hit==button.Handle));
      }
    }catch{HideButton();State("unavailable");}
  }
  protected override void Dispose(bool disposing){
    if(disposing){timer.Dispose();button.Dispose();}
    base.Dispose(disposing);
  }
}