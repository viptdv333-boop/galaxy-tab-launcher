using System;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Collections.Generic;

// Runs on TouchEdge's UI thread. Only the rounded strip receives input.
sealed partial class SideEdge : Form {
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
  [DllImport("user32.dll")] static extern bool GetPointerType(uint id,out uint kind);
  static readonly List<SideEdge> strips=new List<SideEdge>();
  static volatile int[] prefs;
  static int ticks;
  readonly int owner;
  readonly Rectangle screen;
  int[] options;
  int pointer=-1;
  Point start;
  int since,delay,initialTop;
  bool canMove,previewLeft,displaced;
  readonly Timer hold=new Timer();
  double scale;
  bool fired,moving;
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams{
    get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}
  }
  internal static bool Configure(string command){
    var parts=command.Split(':');var v=new int[8];
    if(parts.Length!=9)return false;
    int[] lo={0,0,0,64,5,10,0,0},hi={1,1,100,240,15,100,1,0xffffff};
    for(int i=0;i<v.Length;i++)
      if(!int.TryParse(parts[i+1],out v[i])||v[i]<lo[i]||v[i]>hi[i])return false;
    prefs=v;return true;
  }
  internal static Rectangle Area(Rectangle b,double dpi,bool left,int pos,int length,int width){
    int w=(int)Math.Round(width*dpi),h=Math.Min((int)(length*dpi),Math.Max(28,b.Height/2));
    int offset=Math.Min(b.Height/5,(int)(76*dpi));
    return new Rectangle(left?b.Left:b.Right-w,b.Top+offset+(b.Height-h-offset*2)*pos/100,w,h);
  }
  internal static void Reserve(List<Rectangle> used){
    foreach(var strip in strips)if(strip.Visible)used.Add(strip.Bounds);
  }
  internal static bool Pull(bool left,int dx,int dy,double dpi){
    return (left?dx:-dx)>=22*dpi&&Math.Abs(dx)>Math.Abs(dy)*1.08;
  }
  SideEdge(int owner,Rectangle screen){
    this.owner=owner;this.screen=screen;
    hold.Tick+=delegate{hold.Stop();if(pointer>=0&&canMove&&!fired)BeginMove();};
    FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
    StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
    Bounds=new Rectangle(screen.X,screen.Y,24,100);
    scale=Math.Max(1,GetDpiForWindow(Handle)/96.0);
  }
  void Apply(int[] v){
    CancelInput();options=v;
    Bounds=Area(screen,scale,v[1]==1,v[2],v[3],v[4]);
    var r=new Region(new Rectangle(0,Width/2,Width,Height-Width));
    using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
      path.AddEllipse(0,0,Width,Width);path.AddEllipse(0,Height-Width,Width,Width);r.Union(path);
    }
    Region=r;BackColor=Color.FromArgb(255,(v[7]>>16)&255,(v[7]>>8)&255,v[7]&255);
    Opacity=v[5]/100.0;
  }
  internal static void Sync(int pid,IntPtr desktop,IntPtr dock){
    var v=prefs;
    if(v==null)return;
    if(ticks++%12==0||strips.Count==0){
      var displays=Screen.AllScreens;
      if(displays.Length!=strips.Count||Array.Exists(displays,s=>!strips.Exists(e=>e.screen==s.Bounds))){
        foreach(var s in strips)s.Dispose();strips.Clear();
        foreach(var s in displays)strips.Add(new SideEdge(pid,s.Bounds));
      }
    }
    IntPtr fg=GetForegroundWindow();int front;GetWindowThreadProcessId(fg,out front);
    foreach(var s in strips){
      if(s.options!=v)s.Apply(v);
      bool show=v[0]==1&&(fg==desktop||fg==dock||front!=pid||!IsWindowVisible(fg));
      if(show&&!s.Visible)s.Show();
      if(!show&&s.Visible){s.CancelInput();s.Hide();}
      s.AlignBands(fg,front);
    }
  }
  void CancelInput(){
    hold.Stop();pointer=-1;canMove=false;
    if(!moving)return;
    moving=false;
    Bounds=Area(screen,scale,options[1]==1,options[2],options[3],options[4]);
    Opacity=options[5]/100.0;
  }
  void BeginMove(){
    hold.Stop();moving=true;displaced=false;
    previewLeft=options[1]==1;
    Opacity=1;
  }
  // Offset from the original grab point so dragging the tip doesn't jump.
  // Snap to the nearest edge, with a small dead zone at the center.
  int PreviewPosition(Point p){
    int mid=screen.Left+screen.Width/2;
    if(p.X<mid-12*scale)previewLeft=true;
    if(p.X>mid+12*scale)previewLeft=false;
    int top=Area(screen,scale,true,0,options[3],options[4]).Top;
    int bottom=Area(screen,scale,true,100,options[3],options[4]).Top;
    int pos=Math.Max(0,Math.Min(100,(int)Math.Round((initialTop+p.Y-start.Y-top)*100.0/Math.Max(1,bottom-top))));
    if(p.Y==start.Y)pos=options[2];
    var target=Area(screen,scale,previewLeft,pos,options[3],options[4]);
    if(Bounds!=target)Bounds=target;
    return pos;
  }
  void Input(int id,int phase,Point p){
    if(phase==0&&pointer<0){
      pointer=id;start=p;initialTop=Top;fired=moving=false;
      since=Environment.TickCount;delay=TouchEdge.HeaderDelay;
      canMove=options[6]==0;
      if(canMove){hold.Interval=delay;hold.Start();}
      return;
    }
    if(id!=pointer)return;
    if(phase==3){CancelInput();return;}
    int dx=p.X-start.X,dy=p.Y-start.Y;
    if(!fired){
      if(canMove&&!moving){
        if(unchecked(Environment.TickCount-since)>=delay)BeginMove();
        else if(Math.Max(Math.Abs(dx),Math.Abs(dy))>10*scale){canMove=false;hold.Stop();}
      }
      if(moving){
        if(Math.Max(Math.Abs(dx),Math.Abs(dy))>6*scale)displaced=true;
        if(!displaced){if(phase==2)CancelInput();return;}
        int pos=PreviewPosition(p);
        if(phase==2){
          int side=previewLeft?1:0;
          moving=false;Opacity=options[5]/100.0;
          if(pos!=options[2]||side!=options[1])
            Console.WriteLine("corner sidepos "+pos+" "+side);
        }
      }else if(Pull(options[1]==1,dx,dy,scale)){
        fired=true;hold.Stop();AllowSetForegroundWindow(owner);
        Console.WriteLine("corner side "+screen.Left+" "+screen.Top);
      }
    }
    if(phase==2)CancelInput();
  }
  protected override void WndProc(ref Message m){
    if(m.Msg==0x24b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
    if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
      long w=m.WParam.ToInt64(),p=m.LParam.ToInt64();
      int id=(int)(w&65535);uint kind;
      if(m.Msg==0x246&&(!GetPointerType((uint)id,out kind)||(kind!=2&&kind!=3))){base.WndProc(ref m);return;}
      int phase=m.Msg==0x24c||(w&0x80000000L)!=0?3:m.Msg==0x246?0:m.Msg==0x245?1:2;
      Point at=new Point((short)p,(short)(p>>16));
      if(bands==null||(phase==0&&GetPointerType((uint)id,out kind)&&kind!=2)||
        !bands[options[1]==1?0:1].Feed(id,phase,at))Input(id,phase,at);
      m.Result=IntPtr.Zero;return;
    }
    base.WndProc(ref m);
  }
}
