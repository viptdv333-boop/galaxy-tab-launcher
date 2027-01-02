using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Threading;

// Split the top edge equally between notifications and quick settings. Windows implicitly captures the touch
// pointer on contact, even after the finger leaves the narrow window.
sealed partial class TouchEdge : Form {
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
  [DllImport("user32.dll")] static extern bool GetPointerType(uint id,out uint kind);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,int flags);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h,uint key,byte alpha,int flags);
  static void Present(Form surface,bool show){
    if(IsWindowVisible(surface.Handle)==show)return;
    if(show)SetLayeredWindowAttributes(surface.Handle,0,(byte)Math.Round(255*surface.Opacity),2);
    SetWindowPos(surface.Handle,new IntPtr(-1),0,0,0,0,show?0x53:0x97);
  }
  readonly bool right;
  readonly int owner;
  readonly Rectangle display;
  double scale;
  int current=-1;
  // Both halves of the top edge share this state on one display.
  internal sealed class Contacts {
    readonly System.Collections.Generic.Dictionary<int,Point> starts=new System.Collections.Generic.Dictionary<int,Point>();
    readonly System.Collections.Generic.HashSet<int> pulled=new System.Collections.Generic.HashSet<int>();
    bool chord,fired,released;
    int since,lifted;
    public void Reset(){starts.Clear();pulled.Clear();chord=fired=released=false;}
    public void Down(int id,Point at,int now){
      if(starts.Count==0||unchecked((uint)(now-since))>2800){Reset();since=now;}
      starts[id]=at;
      if(starts.Count>=2){
        chord=true;
        if(released||starts.Count!=2||unchecked((uint)(now-since))>300)fired=true;
      }
    }
    public bool Update(int id,Point pt,bool cancel,bool end,double scale,int now,out bool expand){
      expand=false;
      Point origin;
      if(!starts.TryGetValue(id,out origin))return true;
      if(cancel||released&&unchecked((uint)(now-lifted))>160)fired=true;
      if(!fired&&chord){
        if(IsPull(pt.X-origin.X,pt.Y-origin.Y,scale))pulled.Add(id);
        else pulled.Remove(id);
        if(pulled.Count==2)expand=fired=true;
      }
      bool ignore=chord||fired;
      if(end){
        starts.Remove(id);
        // The two pointer streams can arrive a frame apart. Only carry
        // a completed stroke across the brief gap, never a tap or cancel.
        if(chord&&!fired&&pulled.Contains(id)&&starts.Count==1){released=true;lifted=now;}
        else if(chord)fired=true;
      }
      return ignore;
    }
    public bool Solo(int id){return !chord&&!fired&&starts.Count==1&&starts.ContainsKey(id);}
    public void Done(){fired=true;}
  }
  Contacts fingers;
  Point start;
  bool drag;
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams {
    get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}
  }
  internal static Rectangle Zone(Rectangle screen,bool right,double scale,bool cornerOnly){
    int split=screen.Width/2;
    int width=cornerOnly?Math.Min(screen.Width/3,(int)(330*scale)):(right?screen.Width-split:split);
    return new Rectangle(right?screen.Right-width:screen.Left,screen.Top,width,(int)(56*scale));
  }
  TouchEdge(bool right,int owner,Rectangle bounds){
    this.right=right;this.owner=owner;display=bounds;
    FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;
    StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
    BackColor=Color.Black;Opacity=.009;
    Bounds=new Rectangle(bounds.Left,bounds.Top,100,40);
    scale=Math.Max(1,GetDpiForWindow(Handle)/96.0);
    Bounds=Zone(bounds,right,scale,openPanel!=null);
    FitTop(false);
  }
  // Updated on this same UI thread. While split headers are visible,
  // keep the extended corner targets out of their touch area.
  internal static Rectangle SplitArea;
  bool limited;
  void FitTop(bool split){
    limited=split;
    int w=Width,h=Height;
    var region=new Region(new Rectangle(0,0,w,(int)(12*scale)));
    // Keep the extended hit target near each corner only, clear of window controls.
    int corner=Math.Min(w,(int)(330*scale)),pad=Math.Min(corner,(int)(148*scale));
    if(!split)region.Union(new Rectangle(right?w-corner:pad,0,corner-pad,(int)(25*scale)));
    int edge=(int)(11*scale);
    region.Union(new Rectangle(right?w-edge:0,0,edge,h));
    Region=region;
  }
  static Point XY(IntPtr value){
    long n=value.ToInt64();return new Point((short)n,(short)(n>>16));
  }
  internal static bool IsPull(int dx,int dy,double scale){
    return dy>=28*scale && dy>Math.Abs(dx)*1.1;
  }
  internal static volatile bool Header=true,HeaderMenu=true;
  // One atomic value for both top corners. Zero leaves straight pulls intact.
  internal static volatile int CornerWidth=58;
  internal static bool ConfigureCorner(string command){
    string[] p=command.Split(':');
    if((p.Length!=2&&p.Length!=3)||p[0]!="multicorner"||(p[1]!="0"&&p[1]!="1"))return false;
    int step=3;
    if(p.Length==3&&(!Int32.TryParse(p[2],out step)||step<1||step>5))return false;
    CornerWidth=p[1]=="1"?10+16*step:0;
    return true;
  }
  [StructLayout(LayoutKind.Sequential)]struct Frame{public int l,t,r,b;}
  [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out Frame r);
  [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")]static extern int GetWindowLong(IntPtr h,int index);
  [DllImport("user32.dll")]static extern IntPtr GetWindow(IntPtr h,int cmd);
  static bool HasHeader(IntPtr h,Rectangle screen,double dpi){
    return Header&&openPanel==null&&FullApp(h,screen,dpi);
  }
  internal static bool FullApp(IntPtr h,Rectangle screen,double dpi){
    Frame b;
    return IsWindowVisible(h)&&!IsIconic(h)&&GetWindow(h,4)==IntPtr.Zero&&
      (GetWindowLong(h,-20)&0x80)==0&&(GetWindowLong(h,-16)&0x50000)==0x50000&&GetWindowRect(h,out b)&&
      Math.Abs(b.l-screen.Left)<24*dpi&&Math.Abs(b.r-screen.Right)<24*dpi&&
      Math.Abs(b.t-screen.Top)<18*dpi&&b.b>=screen.Bottom-screen.Height*.2;
  }
  internal static bool InHeader(int x,Rectangle screen,double dpi){
    return Math.Abs(x-(screen.Left+screen.Width/2))<=Math.Min(68*dpi,screen.Width*.08);
  }
  // Transparent to input. The two existing edge windows still own the contacts.
  sealed class Grip:Form{
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x080000A0;return cp;}
    }
    public Grip(){
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
      AutoScaleMode=AutoScaleMode.None;BackColor=Color.FromArgb(144,146,154);Opacity=.78;
      AccessibleName="Управление окном. Потяните вниз для перехода в DeX";
    }
    public void Align(Rectangle display,double scale){
      int w=(int)Math.Round(54*scale),h=Math.Max(4,(int)Math.Round(4*scale));
      var r=new Rectangle(display.Left+(display.Width-w)/2,display.Top+(int)Math.Round(4*scale),w,h);
      if(Bounds!=r||Region==null){
        Bounds=r;
        using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
          path.AddArc(0,0,h,h,90,180);path.AddArc(w-h,0,h,h,270,180);path.CloseFigure();Region=new Region(path);
        }
      }
      Present(this,true);
    }
  }
  // Non-activating drag feedback. The original edge retains the entire
  // pointer sequence; only a release over the visible target commits it.
  sealed class DropHint:Form{
    readonly bool tile;
    readonly float dpi;
    bool hot;
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x080000A0;return cp;}
    }
    public DropHint(bool tile,double scale,Rectangle box){
      this.tile=tile;dpi=(float)scale;
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
      AutoScaleMode=AutoScaleMode.None;DoubleBuffered=true;Opacity=tile?.95:.84;
      AccessibleName=tile?"Открыть на рабочем столе DeX":"Перенос окна";
      Bounds=box;
      int d=Math.Min(Height,(int)(scale*(tile?52:22)));
      using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
        path.AddArc(0,0,d,d,180,90);path.AddArc(Width-d,0,d,d,270,90);
        path.AddArc(Width-d,Height-d,d,d,0,90);path.AddArc(0,Height-d,d,d,90,90);path.CloseFigure();
        Region=new Region(path);
      }
      PaintState(false);
    }
    public void PaintState(bool value){
      if(hot==value&&IsHandleCreated&&IsWindowVisible(Handle))return;
      hot=value;
      BackColor=hot?Color.FromArgb(34,104,235):Light?Color.FromArgb(245,246,250):Color.FromArgb(49,51,61);
      ForeColor=hot||!Light?Color.White:Color.FromArgb(24,26,35);
      Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;
      g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
      g.ScaleTransform(dpi,dpi);
      float x=Width/(2*dpi),y=Height/(2*dpi)-(tile?11:0);
      using(var pen=new Pen(ForeColor,2.2f)){
        pen.LineJoin=System.Drawing.Drawing2D.LineJoin.Round;
        g.DrawRectangle(pen,x-14,y-10,28,19);
        if(tile){
          g.DrawLine(pen,x,y+9,x,y+14);g.DrawLine(pen,x-8,y+14,x+8,y+14);
          if(hot)g.DrawLines(pen,new[]{new PointF(x-7,y),new PointF(x-2,y+5),new PointF(x+7,y-5)});
        }else g.DrawLine(pen,x-14,y-5,x+14,y-5);
      }
      if(tile)using(var font=new Font("Segoe UI",14,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var color=new SolidBrush(ForeColor))
        using(var format=new StringFormat{Alignment=StringAlignment.Center})
          g.DrawString("DeX",font,color,x,y+18,format);
    }
  }
  internal static volatile bool Light;
  internal static volatile int HeaderDelay=500;
  System.Windows.Forms.Timer lift;
  DropHint destination,mini;
  int downPid;
  Point last;
  bool ValidSource(){
    int pid;
    return drag&&current>=0&&GetForegroundWindow()==downWindow&&HasHeader(downWindow,display,scale)
      &&GetWindowThreadProcessId(downWindow,out pid)!=0&&pid==downPid&&pid!=owner;
  }
  void ArmHeader(){
    if(!InHeader(start.X,display,scale)||fingers==null||!fingers.Solo(current)||
       GetWindowThreadProcessId(downWindow,out downPid)==0||!ValidSource())return;
    last=start;
    lift=new System.Windows.Forms.Timer{Interval=HeaderDelay};
    lift.Tick+=LiftHeader;lift.Start();
  }
  void StopLift(){
    if(lift!=null){lift.Stop();lift.Dispose();lift=null;}
  }
  void ClearHeader(){
    StopLift();
    if(mini!=null){mini.Dispose();mini=null;}
    if(destination!=null){destination.Dispose();destination=null;}
  }
  protected override void Dispose(bool disposing){
    if(disposing)ClearHeader();
    base.Dispose(disposing);
  }
  void LiftHeader(object sender,EventArgs args){
    if(sender!=lift)return;
    StopLift();
    if(!ValidSource()||!fingers.Solo(current))return;
    int w=Math.Min(display.Width/3,(int)(152*scale)),h=Math.Min(display.Height/3,(int)(96*scale));
    try{
      destination=new DropHint(true,scale,new Rectangle(display.Right-w,display.Top,w,h));
      mini=new DropHint(false,scale,new Rectangle(start.X,start.Y,(int)(56*scale),(int)(41*scale)));
      PositionHint(last);
      Present(destination,true);Present(mini,true);
    }catch{ClearHeader();drag=false;}
  }
  void PositionHint(Point pt){
    destination.PaintState(destination.Bounds.Contains(pt));
    int x=Math.Max(display.Left,Math.Min(display.Right-mini.Width,pt.X-mini.Width/2));
    int y=pt.Y-(int)(76*scale);
    if(y<display.Top)y=pt.Y+(int)(27*scale);
    if(destination.Bounds.IntersectsWith(new Rectangle(x,y,mini.Width,mini.Height)))y=destination.Bottom+(int)(8*scale);
    mini.Location=new Point(x,y);
  }
  bool HeaderContact(Point pt,bool end,bool cancel){
    if(lift==null&&destination==null)return false;
    if(cancel||!ValidSource()){ClearHeader();drag=false;return true;}
    last=pt;
    if(destination==null){
      if(end&&HeaderMenu&&Math.Abs(start.X-(display.Left+display.Width/2))<=40*scale&&
          Math.Abs(pt.X-start.X)<=10*scale&&Math.Abs(pt.Y-start.Y)<=10*scale){
        StopLift();drag=false;
        TabletPanel.ToggleFullMenu(downWindow,downPid,display,scale);
        return true;
      }
      if(end||Math.Abs(pt.X-start.X)>12*scale||Math.Abs(pt.Y-start.Y)>12*scale)StopLift();
      return false;
    }
    if(!end){PositionHint(pt);return true;}
    bool commit=destination.Bounds.Contains(pt);
    ClearHeader();
    if(commit&&ValidSource()){
      AllowSetForegroundWindow(owner);
      Console.WriteLine("corner deskpull "+downWindow.ToInt64()+"-"+downPid);
    }
    drag=false;return true;
  }
  IntPtr downWindow;
  // A straight pull still belongs to the shade, including at the very corner.
  internal static bool IsDiagonal(int distance,int inward,int down,double dpi){
    int width=CornerWidth;
    return width>0&&distance>=0&&distance<=width*dpi&&inward>=26*dpi&&down>=26*dpi&&
      down<=inward*1.65&&inward<=down*1.9;
  }
  void Panel(string name){
    IntPtr h=GetForegroundWindow();int pid;
    var origin=GetWindowThreadProcessId(h,out pid)!=0&&pid!=owner?" "+h.ToInt64()+"-"+pid:"";
    Console.WriteLine("corner "+name+" "+display.Left+" "+display.Top+origin);
  }
  void Progress(Point pt){
    if(!drag)return;
    int dx=pt.X-start.X,dy=pt.Y-start.Y;
    int inset=right?display.Right-start.X:start.X-display.Left;
    int inward=right?-dx:dx;
    bool corner=openPanel==null&&IsDiagonal(inset,inward,dy,scale);
    if(!corner){
      if(!IsPull(dx,dy,scale))return;
      // Wait through the first few samples of a shallow diagonal.
      if(CornerWidth>0&&openPanel==null&&inset<=CornerWidth*scale&&inward>=dy*.58&&dy<45*scale)return;
    }
    drag=false;
    if(fingers!=null&&current>=0)fingers.Done();
    AllowSetForegroundWindow(owner);
    if(openPanel!=null){openPanel(display);return;}
    IntPtr fg=GetForegroundWindow();int pid;
    if(fg!=downWindow)return;
    if(corner||(InHeader(start.X,display,scale)&&HasHeader(fg,display,scale))){
      if(GetWindowThreadProcessId(fg,out pid)!=0&&pid!=owner)
        Console.WriteLine((corner?"corner popup ":"corner deskpull ")+fg.ToInt64()+"-"+pid);
      return;
    }
    Panel(right?"quick":"notifications");
  }
  protected override void WndProc(ref Message m){
    if(m.Msg==0x024b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
    if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
      int id=(int)(m.WParam.ToInt64()&65535);
      if(m.Msg==0x246){
        uint kind;
        if(!GetPointerType((uint)id,out kind)||(kind!=2&&kind!=3)){base.WndProc(ref m);return;}
        if(fingers!=null)fingers.Down(id,XY(m.LParam),Environment.TickCount);
        if(current<0){current=id;downWindow=GetForegroundWindow();start=XY(m.LParam);drag=true;ArmHeader();}
        else ClearHeader();
      }else{
        bool cancel=m.Msg==0x24c||(m.WParam.ToInt64()&0x80000000L)!=0;
        bool end=cancel||m.Msg!=0x245;
        bool expand=false;
        bool multi=fingers!=null&&fingers.Update(id,XY(m.LParam),cancel,end,scale,Environment.TickCount,out expand);
        if(expand){AllowSetForegroundWindow(owner);Panel("expanded");}
        if(current==id){
          if(!HeaderContact(XY(m.LParam),end,multi||cancel)&&!multi&&!cancel)Progress(XY(m.LParam));
          if(end){drag=false;current=-1;}
        }
      }
      m.Result=IntPtr.Zero;return;
    }
    base.WndProc(ref m);
  }
  protected override void OnMouseDown(MouseEventArgs e){
    if(current<0&&e.Button==MouseButtons.Left){Capture=true;downWindow=GetForegroundWindow();start=PointToScreen(e.Location);drag=true;}
  }
  protected override void OnMouseMove(MouseEventArgs e){if(current<0&&Capture)Progress(PointToScreen(e.Location));}
  protected override void OnMouseUp(MouseEventArgs e){if(current<0){drag=false;Capture=false;}}
  // Classify in logical units. A slow upward stroke is still Home unless
  // it actually pauses above the threshold. Retreating cancels the stroke.
  internal sealed class BottomStroke {
    internal const int Hold=320;
    internal bool Moved,Up;
    internal int pause;
    int started,axis;
    Point origin,anchor;
    bool crossed;
    internal void Begin(Point pt,int now){
      origin=pt;started=now;axis=0;Moved=Up=crossed=false;
    }
    internal bool Recent(int now){return Up&&unchecked(now-pause)>=Hold;}
    internal string Step(Point pt,double dpi,int now,bool end){
      double x=(pt.X-origin.X)/dpi,y=(origin.Y-pt.Y)/dpi;
      double dx=Math.Abs(x);
      if(!Moved&&Math.Max(dx,Math.Abs(y))>=11)Moved=true;
      if(axis==0&&Moved){
        if(y>dx*1.18)axis=1;
        else if(dx>Math.Abs(y)*1.35)axis=2;
      }
      bool above=axis==1&&y>=42&&y>dx*1.1;
      if(above&&(!Up||Math.Abs(pt.X-anchor.X)>10*dpi||Math.Abs(pt.Y-anchor.Y)>10*dpi)){
        anchor=pt;pause=now;
      }
      Up=above;
      bool across=axis==2&&dx>=48&&dx>Math.Abs(y)*1.5;
      if(above||across)crossed=true;
      if(!end)return null;
      if(Up)return Recent(now)?"recent":"home";
      if(across&&unchecked(now-started)<1250)return x>0?"older":"newer";
      return crossed?null:"dock";
    }
  }
  // Only painted during a one-finger lift, never part of hit testing.
  sealed class BottomHint:Form {
    readonly float dpi;
    bool recent,light;
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x080000a0;return cp;}
    }
    internal BottomHint(double scale){
      dpi=(float)scale;
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
      StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;DoubleBuffered=true;
      Opacity=.91;
      int d=(int)(40*scale);
      Size=new Size(d,d);
      using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
        path.AddEllipse(0,0,d,d);Region=new Region(path);
      }
    }
    internal void Draw(Point p,Rectangle screen,bool held){
      int x=Math.Max(screen.Left,Math.Min(screen.Right-Width,p.X-Width/2));
      int y=Math.Max(screen.Top,Math.Min(screen.Bottom-Height,p.Y-(int)(82*dpi)));
      if(!Visible||light!=Light||recent!=held){
        recent=held;light=Light;
        BackColor=held?Color.FromArgb(44,110,225):light?Color.FromArgb(246,246,251):Color.FromArgb(42,43,52);
        ForeColor=light&&!held?Color.FromArgb(26,27,32):Color.White;
        Invalidate();
      }
      Location=new Point(x,y);
      if(!Visible)Show();
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;
      g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
      g.TranslateTransform(Width/2f,Height/2f);g.ScaleTransform(dpi,dpi);
      using(var pen=new Pen(ForeColor,2f)){
        pen.StartCap=pen.EndCap=System.Drawing.Drawing2D.LineCap.Round;
        if(recent)for(int i=-6;i<=6;i+=6)g.DrawLine(pen,-8,i,8,i);
        else using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
          path.AddArc(-8,-8,6,6,180,90);path.AddArc(2,-8,6,6,270,90);
          path.AddArc(2,2,6,6,0,90);path.AddArc(-8,2,6,6,90,90);
          path.CloseFigure();g.DrawPath(pen,path);
        }
      }
    }
  }
  // One non-activating touch target per display. Keep the initiating contact
  // here until release so the newly revealed app buttons never receive it.
  sealed class DockSensor : Form {
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h,int flags);
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {
      get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}
    }
    readonly SideEdge.Swipe swipe=new SideEdge.Swipe();
    readonly BottomStroke stroke=new BottomStroke();
    BottomHint hint;
    Point last;
    readonly System.Windows.Forms.Timer rest=new System.Windows.Forms.Timer();
    readonly AppContact.DoubleTap pair=new AppContact.DoubleTap();
    int tapStart;
    readonly Rectangle display;
    readonly double scale;
    IntPtr source;
    int sourcePid;
    public DockSensor(Rectangle screen,double dpi){
      display=screen;scale=dpi;
      SetStyle(ControlStyles.StandardDoubleClick,true);
      rest.Tick+=delegate{rest.Stop();if(GetForegroundWindow()==source)Feedback(Environment.TickCount);else Reset();};
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
      AutoScaleMode=AutoScaleMode.None;BackColor=Color.Black;Opacity=.005;
      int height=(int)Math.Ceiling(11*dpi);
      Bounds=new Rectangle(screen.Left,screen.Bottom-height,screen.Width,height);
    }
    public void Sync(){
      IntPtr panel=TabletPanel.DisplayDock(MonitorFromWindow(Handle,2));
      bool needed=panel!=IntPtr.Zero&&!IsWindowVisible(panel);
      if(!needed||(swipe.Active&&GetForegroundWindow()!=source)){pair.Reset();if(swipe.Active)Reset();}
      Present(this,needed);
    }
    protected override void Dispose(bool disposing){
      if(disposing){rest.Dispose();if(hint!=null)hint.Dispose();}
      base.Dispose(disposing);
    }
    void EndSingle(){
      rest.Stop();
      if(hint!=null&&hint.Visible)hint.Hide();
    }
    void Reset(){EndSingle();swipe.Reset();source=IntPtr.Zero;}
    void Feedback(int now){
      rest.Stop();
      if(!stroke.Up){
        if(hint!=null&&hint.Visible)hint.Hide();
        return;
      }
      if(hint==null)hint=new BottomHint(scale);
      hint.Draw(last,display,stroke.Recent(now));
      int remaining=BottomStroke.Hold-unchecked(now-stroke.pause);
      if(remaining>0){rest.Interval=remaining;rest.Start();}
    }
    void Touch(int id,int phase,Point pt){
      int now=Environment.TickCount;
      if(phase==0&&!swipe.Active){
        source=GetForegroundWindow();
        if(GetWindowThreadProcessId(source,out sourcePid)==0||sourcePid==ownerPid){
          pair.Reset();Reset();return;
        }
        stroke.Begin(pt,now);
        tapStart=now;
      }
      if(phase!=0&&!swipe.Active)return;
      int pid;
      if(source!=GetForegroundWindow()||GetWindowThreadProcessId(source,out pid)==0||pid!=sourcePid){
        Reset();return;
      }
      bool pick;
      if(swipe.Bottom(id,phase,pt,scale,now,out pick)){
        pair.Reset();EndSingle();
        if(pick&&SideEdge.SplitEnabled&&FullApp(source,display,scale)){
          AllowSetForegroundWindow(ownerPid);
          Console.WriteLine("corner sidesplit "+display.Left+" "+display.Top+" "+
            source.ToInt64()+"-"+pid+" bottom");
        }
        return;
      }
      if(phase==3){pair.Reset();Reset();return;}
      string action=stroke.Step(pt,scale,now,phase==2);
      if(phase!=2){
        if(stroke.Moved)pair.Reset();
        last=pt;Feedback(now);return;
      }
      if(action=="dock"){
        if(stroke.Moved||unchecked((uint)(now-tapStart))>550)pair.Reset();
        else if(pair.Complete(source,pt,now,(int)(28*scale))){Reveal();return;}
        Reset();return;
      }
      pair.Reset();
      string origin=source.ToInt64()+"-"+pid;
      Reset();
      if(action==null)return;
      AllowSetForegroundWindow(ownerPid);
      Console.WriteLine("corner bottomnav "+display.Left+" "+display.Top+" "+origin+" "+action);
    }
    void Reveal(){
      Reset();
      AllowSetForegroundWindow(ownerPid);
      Console.WriteLine("corner dock "+(Left+Width/2)+" "+(Top+Height/2));
    }
    protected override void WndProc(ref Message m){
      if(m.Msg==0x024b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
      if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
        long w=m.WParam.ToInt64();int id=(int)(w&65535);uint kind;
        if(!GetPointerType((uint)id,out kind)||kind==4){base.WndProc(ref m);return;}
        else Touch(id,m.Msg==0x24c||(w&0x80000000L)!=0?3:m.Msg==0x246?0:m.Msg==0x245?1:2,XY(m.LParam));
        m.Result=IntPtr.Zero;return;
      }
      base.WndProc(ref m);
    }
    protected override void OnMouseDoubleClick(MouseEventArgs e){if(e.Button==MouseButtons.Left)Reveal();}
  }
  static int ownerPid;
  internal static IntPtr DockWindow;
  static Action<Rectangle> openPanel;
  public static void Run(int pid,Action<Rectangle> open=null,Action sync=null){
    openPanel=open;ownerPid=pid;
    if(open==null)
    try{using(var stop=EventWaitHandle.OpenExisting(@"Local\GalaxyTabletReturn"))stop.Set();}catch(WaitHandleCannotBeOpenedException){}
    var thread=new Thread(delegate(){
      try{
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        AppContact appTaps=open==null?new AppContact(pid){OnAppTap=TabletPanel.HideFullMenu}:null;
        if(appTaps!=null&&!appTaps.Start())appTaps=null;
        var edges=new System.Collections.Generic.List<TouchEdge>();
        var bottom=new System.Collections.Generic.List<DockSensor>();
        var t=new System.Windows.Forms.Timer{Interval=180};
        Grip grip=null;
        int check=0;
        t.Tick+=delegate{
          if(check++%12==0){
            var screens=Screen.AllScreens;
            if(edges.Count!=screens.Length*(open==null?2:1)||Array.Exists(screens,s=>!edges.Exists(e=>e.display==s.Bounds))){
              if(appTaps!=null)appTaps.RefreshDisplays();
              foreach(var e in edges)e.Dispose();edges.Clear();
              foreach(var b in bottom)b.Dispose();bottom.Clear();
              foreach(var s in screens){
                var contacts=open==null?new Contacts():null;
                foreach(bool r in (open==null?new[]{true,false}:new[]{true}))edges.Add(new TouchEdge(r,pid,s.Bounds){fingers=contacts});
                if(open==null)bottom.Add(new DockSensor(s.Bounds,edges[edges.Count-1].scale));
              }
              Console.WriteLine("corner ready");
            }
          }
          foreach(var b in bottom)b.Sync();
          if(sync!=null)try{sync();}catch{}
          int fg;IntPtr active=GetForegroundWindow();GetWindowThreadProcessId(active,out fg);
          if(active==DockWindow||!IsWindowVisible(active))fg=0;
          bool found=false;
          foreach(var e in edges){
            if((e.lift!=null||e.destination!=null)&&(!e.ValidSource()||!e.fingers.Solo(e.current))){
              e.ClearHeader();e.drag=false;
            }
            bool shared=SplitArea.IntersectsWith(e.display);
            if(e.limited!=shared)e.FitTop(shared);
            if(!found&&e.right&&fg!=0&&fg!=pid&&HasHeader(active,e.display,e.scale)){
              if(grip==null)grip=new Grip();
              grip.Align(e.display,e.scale);found=true;
            }
            if(fg!=pid&&!IsWindowVisible(e.Handle)){e.current=-1;e.drag=false;Present(e,true);}
            else if(fg==pid&&IsWindowVisible(e.Handle)){if(e.fingers!=null)e.fingers.Reset();Present(e,false);}
          }
          if(!found&&grip!=null)Present(grip,false);
        };
        t.Start();Application.Run();GC.KeepAlive(appTaps);if(grip!=null)grip.Dispose();
      }catch{try{Console.WriteLine("corner failed");}catch{}}
    });
    thread.IsBackground=true;thread.SetApartmentState(ApartmentState.STA);thread.Start();
  }
}
