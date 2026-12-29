using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

partial class TabletPanel {
  [DllImport("user32.dll",EntryPoint="SetWindowLongW",SetLastError=true)] static extern int SetStyle(IntPtr h,int slot,int value);
  [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(IntPtr h,out uint key,out byte alpha,out uint flags);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h,uint key,byte alpha,uint flags);
  [DllImport("user32.dll",EntryPoint="PostMessageW")] static extern bool PostClose(IntPtr h,int message,IntPtr w,IntPtr l);
  static readonly Dictionary<IntPtr,Popup> popups=new Dictionary<IntPtr,Popup>();
  static PopupHeader header;
  static DeskCaption caption;
  static DeskOptions options;
  static void ClearCaption(){
    if(caption!=null)caption.Release();
    if(options!=null)options.Release();
  }
  static void ArrangeHeader(Popup p,Rectangle frame,Rectangle work){
    if(!p.desk){
      ClearCaption();header.Attach(p,frame,work);return;
    }
    header.Release();
    if(caption==null){caption=new DeskCaption();options=new DeskOptions();}
    caption.Attach(p,frame,work);options.Sync(p,work);
  }
  static PopupBorder border;
  static IconTray tray;
  static volatile bool lightPopup;
  static int sequence;
  static int Limit(int n,int lo,int hi){return Math.Max(lo,Math.Min(hi,n));}
  static Rectangle Box(Rect r){return Rectangle.FromLTRB(r.l,r.t,r.r,r.b);}
  static Rectangle Available(IntPtr h){
    var monitor=MonitorFromWindow(h,2);var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
    if(!GetMonitorInfo(monitor,ref m))return Rectangle.Empty;
    var a=m.work;
    if(dock!=IntPtr.Zero)a.b=Math.Min(a.b,DockTop(monitor,m.bounds));
    return Box(a);
  }
  // A popup is always an explicit user choice, not any arbitrary non-maximized window.
  sealed class Popup {
    public IntPtr hwnd;
    public int pid,order;
    public byte alpha=255;
    public bool parked,desk,pinnedMenu;
    public Rectangle restore;
    public DeskPlacement fullscreen,lastDesk;
    public long waitingForZoom;
    public int side,tabY;
    public Size hiddenSize;
    public long pending;
    // X leaves pop-up view. Do not discard layout state until Windows
    // confirms the minimize, since a busy app may decline the request.
    public long leaving;
    public Bitmap icon;
    int originalStyle;
    bool opacityChanged;
    byte originalAlpha;
    uint originalKey,originalFlags;
    const int Layer=0x80000;
    public bool Alive(){return Owned(hwnd,pid)&&IsWindowVisible(hwnd);}
    public bool Current(){return Alive()&&GetForegroundWindow()==hwnd&&!IsIconic(hwnd)&&!IsZoomed(hwnd)&&IsWindowEnabled(hwnd);}
    public Rectangle Frame(){
      Rect frame;
      if(DwmGetWindowAttribute(hwnd,9,out frame,16)!=0&&!GetWindowRect(hwnd,out frame))return Rectangle.Empty;
      return Box(frame);
    }
    public void ResetOpacity(){
      if(!opacityChanged||!Owned(hwnd,pid))return;
      if((originalStyle&Layer)==0){
        int style=GetWindowLong(hwnd,-20);
        if((style&Layer)!=0){
          SetLayeredWindowAttributes(hwnd,0,255,2);
          SetStyle(hwnd,-20,style&~Layer);
          SetWindowPos(hwnd,IntPtr.Zero,0,0,0,0,0x4037);
        }
      }else SetLayeredWindowAttributes(hwnd,originalKey,originalAlpha,originalFlags);
      opacityChanged=false;alpha=255;
    }
    public bool Fade(byte amount){
      if(!Current())return false;
      if(amount==255){ResetOpacity();return true;}
      if(!opacityChanged){
        originalStyle=GetWindowLong(hwnd,-20);
        if((originalStyle&Layer)!=0){
          // Per-pixel layered windows own their own alpha pipeline.
          if(!GetLayeredWindowAttributes(hwnd,out originalKey,out originalAlpha,out originalFlags)||originalFlags==0)return false;
        }else{
          originalFlags=originalKey=0;
          SetStyle(hwnd,-20,originalStyle|Layer);
          if((GetWindowLong(hwnd,-20)&Layer)==0)return false;
        }
        opacityChanged=true;
      }
      if(!SetLayeredWindowAttributes(hwnd,originalKey,amount,originalFlags|2)){ResetOpacity();return false;}
      alpha=amount;return true;
    }
    public void LoadIcon(){
      if(icon!=null)return;
      try{
        var data=WindowSwitch.WindowIcon(hwnd);
        if(data!=null)using(var ms=new MemoryStream(Convert.FromBase64String(data.Substring(data.IndexOf(',')+1))))
          using(var b=new Bitmap(ms))icon=PopupIcon(b);
      }catch{}
      if(icon==null)icon=SystemIcons.Application.ToBitmap();
    }
  }
  static void BeginPopup(IntPtr h){
    int pid;GetWindowThreadProcessId(h,out pid);Popup p;
    if(popups.TryGetValue(h,out p)&&p.pid==pid){p.leaving=0;p.parked=false;p.side=0;return;}
    EndPopup(h);
    popups[h]=new Popup{hwnd=h,pid=pid};
  }
  static void EndPopup(IntPtr h){
    Popup p;
    if(!popups.TryGetValue(h,out p))return;
    popups.Remove(h);p.ResetOpacity();
    if(p.icon!=null){p.icon.Dispose();p.icon=null;}
  }
  // Match the launcher's white-glyph treatment in captions, edge tabs
  // and minimized bubbles. Classify once on receipt, never on each frame.
  static Bitmap PopupIcon(Bitmap original){
    int transparent=0,solid=0,pale=0;
    using(var sample=new Bitmap(original,32,32)){
      for(int y=0;y<32;y++)for(int x=0;x<32;x++){
        var pixel=sample.GetPixel(x,y);
        if(pixel.A<24)transparent++;
        if(pixel.A<144)continue;
        solid++;
        if(pixel.R>=220&&pixel.G>=220&&pixel.B>=220)pale++;
      }
    }
    if(transparent<150||solid<16||pale<.985*solid)return new Bitmap(original);
    var tile=new Bitmap(96,96);
    using(var g=Graphics.FromImage(tile))
    using(var path=RoundBox(new Rectangle(0,0,96,96),25))
    using(var colors=new System.Drawing.Imaging.ImageAttributes()){
      g.SmoothingMode=SmoothingMode.AntiAlias;
      g.InterpolationMode=InterpolationMode.HighQualityBicubic;
      g.FillPath(Brushes.White,path);
      var matrix=new System.Drawing.Imaging.ColorMatrix();
      matrix.Matrix00=matrix.Matrix11=matrix.Matrix22=0;
      colors.SetColorMatrix(matrix);
      g.DrawImage(original,new Rectangle(11,11,74,74),0,0,original.Width,original.Height,GraphicsUnit.Pixel,colors);
    }
    return tile;
  }
  static int iconVersion;
  static bool SetPopupIcon(string command){
    var a=command.Split(':');
    IntPtr h;
    if(a.Length!=3||a[2].Length>90000||!Candidate(a[1],out h))return false;
    try{
      using(var ms=new MemoryStream(Convert.FromBase64String(a[2])))
      using(var img=new Bitmap(ms)){
        if(img.Width>192||img.Height>192)return false;
        lock(modeGate){
          Popup p;
          if(!popups.TryGetValue(h,out p)||(!p.parked&&!p.desk)||!p.Alive())return false;
          var next=PopupIcon(img);
          if(p.icon!=null)p.icon.Dispose();
          p.icon=next;iconVersion++;return true;
        }
      }
    }catch{return false;}
  }
  static void SyncPopups(IntPtr desktop,IntPtr bar){
    if(!System.Threading.Monitor.TryEnter(modeGate))return;
    try{
      if(popups.Count==0){
        ClearTabs();
        ClearCaption();
        if(header!=null){header.Release();border.Release();}
        if(tray!=null)tray.Clear();
        return;
      }
      var fg=GetForegroundWindow();
      Popup current=null;
      var parked=new List<Popup>();
      foreach(var p in new List<Popup>(popups.Values)){
        var h=p.hwnd;
        if(!p.Alive()){EndPopup(h);floating.Remove(h);continue;}
        if(p.leaving!=0){
          if(IsIconic(h)){EndPopup(h);floating.Remove(h);continue;}
          if(DateTime.UtcNow.Ticks<p.leaving)continue;
          p.leaving=0;
        }
        if(IsZoomed(h)){
          if(p.desk&&(p.fullscreen!=null||p.lastDesk!=null)){
            if(p.fullscreen==null){
              p.fullscreen=p.lastDesk;p.ResetOpacity();floating.Remove(h);
            }
            p.waitingForZoom=0;
          }else{EndPopup(h);floating.Remove(h);}
          continue;
        }
        if(p.fullscreen!=null){
          // ShowWindowAsync may not have run yet. Minimized windows also
          // report !IsZoomed and must keep their pre-maximize placement.
          if(IsIconic(h)||DateTime.UtcNow.Ticks<p.waitingForZoom)continue;
          p.fullscreen=null;p.waitingForZoom=0;floating[h]=p.pid;
        }
        if(IsIconic(h)){
          if(p.parked)parked.Add(p);
          continue;
        }
        if(p.parked&&p.pending>DateTime.UtcNow.Ticks)continue;
        if(p.side!=0){
          if(p.parked)Recenter(p);
          p.side=0;
        }
        p.parked=false;
        if(h==fg&&p.Current())current=p;
      }
      if(current!=null){
        if(header==null){header=new PopupHeader();border=new PopupBorder();}
        var frame=current.Frame();var work=Available(current.hwnd);
        if(frame.Width>48&&frame.Height>48&&!work.IsEmpty){
          border.Attach(current,frame,work);
          ArrangeHeader(current,frame,work);
        }else{header.Release();border.Release();ClearCaption();}
      }else if(header!=null){header.Release();border.Release();ClearCaption();}
      bool covered=fg!=desktop&&fg!=bar&&Owned(fg,launcher)&&IsWindowVisible(fg);
      parked.Sort((a,b)=>b.order.CompareTo(a.order));
      if(covered){if(tray!=null)tray.Suspend();foreach(var tab in tabs.Values)tab.Conceal();return;}
      var ordinary=parked.FindAll(p=>p.side==0);
      if(ordinary.Count==0){if(tray!=null)tray.Clear();}
      else{if(tray==null)tray=new IconTray();tray.Attach(ordinary);}
      SyncTabs(parked);
    }finally{System.Threading.Monitor.Exit(modeGate);}
  }
  static GraphicsPath RoundBox(Rectangle b,int radius){
    var path=new GraphicsPath();int d=Math.Max(1,Math.Min(radius*2,Math.Min(b.Width,b.Height)));
    path.AddArc(b.Left,b.Top,d,d,180,90);path.AddArc(b.Right-d,b.Top,d,d,270,90);
    path.AddArc(b.Right-d,b.Bottom-d,d,d,0,90);path.AddArc(b.Left,b.Bottom-d,d,d,90,90);
    path.CloseFigure();return path;
  }
  abstract class PopupControl:Form {
    protected int finger=-1;
    protected double scale=1;
    protected Point start;
    protected bool moved,light;
    protected Popup item;
    protected Rectangle work,initial;
    protected Color Surface{get{return light?Color.FromArgb(244,245,249):Color.FromArgb(42,43,50);}}
    protected Color Ink{get{return light?Color.FromArgb(35,37,44):Color.FromArgb(245,245,249);}}
    protected Color Accent{get{return light?Color.FromArgb(32,103,232):Color.FromArgb(127,179,255);}}
    protected int U(int n){return (int)Math.Round(n*scale);}
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{get{var p=base.CreateParams;p.ExStyle|=0x08000080;return p;}}
    protected PopupControl(){
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
      DoubleBuffered=true;AutoScaleMode=AutoScaleMode.None;
    }
    public bool OnScreen{get{return IsHandleCreated&&IsWindowVisible(Handle);}}
    public void Conceal(){if(OnScreen)SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x97);}
    protected void Locate(Rectangle bounds,bool pill){
      if(Size!=bounds.Size){
        Size=bounds.Size;
        if(pill)using(var path=RoundBox(ClientRectangle,Height/2))Region=new Region(path);
        Invalidate();
      }
      if(Location!=bounds.Location)Location=bounds.Location;
      if(!OnScreen)SetWindowPos(Handle,new IntPtr(-1),Left,Top,Width,Height,0x50);
    }
    protected bool Prepare(Popup p,Rectangle area){
      bool reset=p!=item||!OnScreen;
      if(reset)Release();
      scale=Math.Max(1,GetDpiForWindow(p.hwnd)/96.0);item=p;work=area;
      if(reset||light!=lightPopup){light=lightPopup;BackColor=Surface;Invalidate();}
      return reset;
    }
    public virtual void Release(){
      finger=-1;item=null;
      Conceal();
    }
    protected bool Valid(){
      Popup p;
      return item!=null&&item.Current()&&popups.TryGetValue(item.hwnd,out p)&&p==item;
    }
    protected void Place(Rectangle next){
      if(!Valid())return;
      var target=new Rect{l=next.Left,t=next.Top,r=next.Right,b=next.Bottom};
      Position(item.hwnd,target,false);
    }
    protected Rectangle ResizeFrom(Point pt,int xEdge,int yEdge){
      int dx=pt.X-start.X,dy=pt.Y-start.Y;
      int w=Math.Min(initial.Width,U(item.desk?248:240)),h=Math.Min(initial.Height,U(165));
      int l=initial.Left,r=initial.Right,t=initial.Top,b=initial.Bottom;
      if(xEdge<0)l=Limit(l+dx,work.Left+U(6),r-w);
      if(xEdge>0)r=Limit(r+dx,l+w,work.Right-U(6));
      if(yEdge<0)t=Limit(t+dy,work.Top+U(item.desk?70:31),b-h);
      if(yEdge>0)b=Limit(b+dy,t+h,work.Bottom-U(6));
      return Rectangle.FromLTRB(l,t,r,b);
    }
    protected abstract void Gesture(int phase,Point pt);
    public void Input(int id,int phase,Point pt){
      if(!System.Threading.Monitor.TryEnter(modeGate)){
        if(id==finger&&phase>=2)finger=-1;
        return;
      }
      try{
        if(phase==0){
          if(finger!=-1)return;
          finger=id;start=pt;moved=false;
        }
        if(finger!=id)return;
        if(phase!=3&&Math.Max(Math.Abs(pt.X-start.X),Math.Abs(pt.Y-start.Y))>U(6))moved=true;
        Gesture(phase,pt);
        if(phase>=2)finger=-1;
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
    protected override void WndProc(ref Message m){
      if(m.Msg==0x024b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
      if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
        uint kind;long w=m.WParam.ToInt64(),loc=m.LParam.ToInt64();int id=(int)(w&65535);
        if(m.Msg==0x246&&(!GetPointerType((uint)id,out kind)||(kind!=2&&kind!=3))){base.WndProc(ref m);return;}
        Input(id,m.Msg==0x24c||(w&0x80000000L)!=0?3:m.Msg==0x246?0:m.Msg==0x247?2:1,
              new Point((short)loc,(short)(loc>>16)));
        m.Result=IntPtr.Zero;return;
      }
      base.WndProc(ref m);
    }
    protected override void OnMouseDown(MouseEventArgs e){if(e.Button==MouseButtons.Left&&finger<0){Capture=true;Input(0,0,PointToScreen(e.Location));}}
    protected override void OnMouseMove(MouseEventArgs e){if(finger==0)Input(0,1,PointToScreen(e.Location));}
    protected override void OnMouseUp(MouseEventArgs e){if(finger==0){Input(0,2,PointToScreen(e.Location));Capture=false;}}
    protected override void OnMouseCaptureChanged(EventArgs e){if(finger==0&&!Capture)Input(0,3,Point.Empty);}
  }
  sealed class PopupBorder:PopupControl {
    int xEdge,yEdge;
    Rectangle hole;
    readonly Rectangle[] grips=new Rectangle[3];
    int gripDepth;
    void AddGrip(Region region,int index,Rectangle rect){
      grips[index]=rect;
      using(var path=RoundBox(rect,Math.Min(rect.Width,rect.Height)/2))region.Union(path);
    }
    protected override void OnPaint(PaintEventArgs e){
      base.OnPaint(e);
      e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
      using(var pen=new Pen(light?Color.Black:Color.White,U(4))){
        pen.StartCap=pen.EndCap=System.Drawing.Drawing2D.LineCap.Round;
        foreach(var grip in grips){
          if(grip.IsEmpty)continue;
          int x=grip.Left+grip.Width/2,y=grip.Top+grip.Height/2;
          if(grip.Width>grip.Height)e.Graphics.DrawLine(pen,x-U(16),y,x+U(16),y);
          else e.Graphics.DrawLine(pen,x,y-U(16),x,y+U(16));
        }
      }
    }
    public PopupBorder(){AccessibleName="Размер окна";Opacity=.13;}
    public void Attach(Popup p,Rectangle frame,Rectangle area){
      if(finger!=-1&&p==item)return;
      bool fresh=Prepare(p,area);
      Reframe(frame,area,fresh);
    }
    long lastResize;
    void Reframe(Rectangle frame,Rectangle area,bool fresh){
      var b=Rectangle.Intersect(area,Rectangle.Inflate(frame,U(15),U(15)));
      if(b.Width<U(50)||b.Height<U(50)){Release();return;}
      var inner=Rectangle.Intersect(frame,b);inner.Offset(-b.X,-b.Y);
      if(fresh||Size!=b.Size||hole!=inner||gripDepth!=U(22)){
        hole=inner;
        using(var outline=RoundBox(new Rectangle(0,0,b.Width,b.Height),U(14))){
          var r=new Region(outline);r.Exclude(inner);
          r.Exclude(new Rectangle(b.Width/2-U(46),0,U(92),U(14)));
          // A snapped frame leaves only 5 DIP, often behind the edge gesture
          // strips. Extend only a short grip into the client on a clipped side.
          Array.Clear(grips,0,grips.Length);
          gripDepth=U(22);
          int y=inner.Top+inner.Height*65/100-U(32);
          if(inner.Width>=U(150)&&inner.Height>=U(135)){
            if(inner.Left<U(12))AddGrip(r,0,new Rectangle(0,y,gripDepth,U(64)));
            if(b.Width-inner.Right<U(12))AddGrip(r,1,new Rectangle(b.Width-gripDepth,y,gripDepth,U(64)));
            if(b.Height-inner.Bottom<U(12))AddGrip(r,2,new Rectangle(inner.Left+inner.Width/2-U(32),b.Height-gripDepth,U(64),gripDepth));
          }
          Invalidate();
          Region=r;
        }
      }
      BackColor=Accent;
      Locate(b,false);
    }
    protected override void Gesture(int phase,Point pt){
      if(!Valid()){Release();return;}
      if(phase==0){
        initial=item.Frame();
        xEdge=pt.X<initial.Left+U(34)?-1:pt.X>=initial.Right-U(34)?1:0;
        yEdge=pt.Y<initial.Top+U(34)?-1:pt.Y>=initial.Bottom-U(34)?1:0;
        return;
      }
      if(phase==3){if(moved)Place(initial);return;}
      if(!moved)return;
      var next=ResizeFrom(pt,xEdge,yEdge);
      Place(next);
      if(phase==2||DateTime.UtcNow.Ticks-lastResize>330000){
        lastResize=DateTime.UtcNow.Ticks;Reframe(next,work,false);
        if(item!=null)ArrangeHeader(item,next,work);
      }
    }
  }

  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
  sealed class PopupHeader:PopupControl {
    enum Tool { HandleBar, Pin, Transparency, Split, Minimize, Maximize, CloseWindow, Back, Slider }
    Tool pressed;
    int mode;
    byte prior;
    bool failed;
    DateTime deadline;
    public PopupHeader(){AccessibleName="Управление всплывающим окном";}
    // A stationary hold lifts a thumbnail. A drag that starts immediately
    // keeps the existing move, maximize and tuck gestures.
    Timer pickup;
    PaneLift thumbnail;
    DeskHint targetHint;
    internal bool Picking{get{return thumbnail!=null;}}
    internal bool Highlighted{get{return targetHint!=null&&targetHint.OnScreen;}}
    void StopPickup(){
      if(pickup==null)return;
      pickup.Stop();pickup.Dispose();pickup=null;
    }
    void ResetPickup(){
      StopPickup();
      if(thumbnail!=null){thumbnail.Dispose();thumbnail=null;}
      if(targetHint!=null)targetHint.Conceal();
    }
    void Lift(object sender,EventArgs e){
      if(sender!=pickup)return;
      if(!System.Threading.Monitor.TryEnter(modeGate))return;
      try{
        StopPickup();
        if(finger<0||moved||!Valid()||item.desk||!OnScreen)return;
        thumbnail=new PaneLift(item.hwnd,initial,work,scale,light);
        thumbnail.Follow(start);
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
    string Target(Point pt,out Rectangle area){
      area=work;
      if(!work.Contains(pt)||Math.Max(Math.Abs(pt.X-start.X),Math.Abs(pt.Y-start.Y))<U(24))return null;
      double x=(pt.X-work.Left)/(double)work.Width,y=(pt.Y-work.Top)/(double)work.Height;
      if(Math.Min(x,1-x)<=Math.Min(y,1-y)){
        if(x>.28&&x<.72)return null;
        area.Width=work.Width/2;
        if(x>.5)area.X=work.Right-area.Width;
        return x>.5?"right":"left";
      }
      if(y>.28&&y<.72)return null;
      area.Height=work.Height/2;
      if(y>.5)area.Y=work.Bottom-area.Height;
      return y>.5?"bottom":"top";
    }
    void TrackPickup(int phase,Point pt){
      Rectangle area;
      string side=Target(pt,out area);
      if(phase==2){
        ResetPickup();
        if(!moved){Open(1);return;}
        if(side!=null)PickSecond(side);
        return;
      }
      if(side!=null){
        if(targetHint==null)targetHint=new DeskHint();
        area.Inflate(-U(5),-U(5));
        targetHint.DrawTarget(area,scale,light);
      }else if(targetHint!=null)targetHint.Conceal();
      thumbnail.Follow(pt);
    }
    void PickSecond(string side){
      if(launcher>0)AllowSetForegroundWindow(launcher);
      Console.WriteLine("corner splitpick "+item.hwnd.ToInt64()+"-"+item.pid+(side==null?"":" "+side));
      Open(item.pinnedMenu?1:0);
    }
    public override void Release(){ResetPickup();mode=0;failed=false;base.Release();}
    protected override void Dispose(bool disposing){
      if(disposing){
        ResetPickup();
        if(targetHint!=null){targetHint.Dispose();targetHint=null;}
      }
      base.Dispose(disposing);
    }
    public void Attach(Popup p,Rectangle frame,Rectangle area){
      if(finger!=-1&&p==item&&work==area)return;
      if(finger!=-1)Release();
      else if(Picking||pickup!=null)ResetPickup();
      if(Prepare(p,area)||DateTime.UtcNow>=deadline)mode=p.pinnedMenu?1:0;
      AlignBar(frame);
    }
    void AlignBar(Rectangle frame){
      int h=U(mode==0?22:48),w=Math.Min(work.Width-U(12),U(mode==0?86:mode==1?312:244));
      int left=Limit(frame.Left+(frame.Width-w)/2,work.Left+U(6),work.Right-w-U(6));
      int top=Limit(frame.Top-h-U(4),work.Top+U(5),work.Bottom-h);
      Locate(new Rectangle(left,top,w,h),true);
    }
    void Open(int next){
      mode=next;failed=false;deadline=DateTime.UtcNow.AddSeconds(6);
      AlignBar(item.Frame());Invalidate();
    }
    Tool Hit(Point p){
      if(mode==0)return Tool.HandleBar;
      if(mode==2)return p.X-Left<U(45)?Tool.Back:Tool.Slider;
      return (Tool)(Limit((int)((p.X-Left)*6.0/Width),0,5)+1);
    }
    bool CanMove(){return pressed==Tool.HandleBar||mode==1;}
    protected override void Gesture(int phase,Point pt){
      if(!Valid()){Release();return;}
      if(phase==0){
        ResetPickup();
        initial=item.Frame();pressed=Hit(pt);prior=item.alpha;
        if(pressed==Tool.HandleBar&&!item.desk){
          pickup=new Timer{Interval=TouchEdge.HeaderDelay};
          pickup.Tick+=Lift;pickup.Start();
        }
        return;
      }
      if(phase>=2||moved)StopPickup();
      if(Picking){
        if(phase==3)ResetPickup();else TrackPickup(phase,pt);
        return;
      }
      if(phase==3){
        if(CanMove()&&moved){Place(initial);AlignBar(initial);}
        if(pressed==Tool.Slider)item.Fade(prior);
        Invalidate();return;
      }
      var h=item.hwnd;
      if(CanMove()&&moved){
        int dx=pt.X-start.X,dy=pt.Y-start.Y;
        if(phase==2&&Tuck(item,start,pt,initial,work,scale)){Release();return;}
        if(phase==2&&pt.Y<=work.Top+U(12)&&dy<-U(22)){Position(h,new Rect(),true);Release();return;}
        var box=initial;
        box.X=Limit(box.X+dx,work.Left,work.Right-box.Width);
        box.Y=Limit(box.Y+dy,work.Top+U(mode==1?57:31),work.Bottom-box.Height);
        Place(box);AlignBar(box);
        if(border!=null)border.Attach(item,box,work);
        return;
      }
      if(pressed==Tool.Slider){
        var part=(pt.X-Left-U(54))/(double)U(166);
        failed=!item.Fade((byte)Limit(64+(int)Math.Round(part*191),64,255));
        deadline=DateTime.UtcNow.AddSeconds(6);Invalidate();return;
      }
      if(phase!=2||moved||!Bounds.Contains(pt)||Hit(pt)!=pressed)return;
      switch(pressed){
        case Tool.HandleBar:case Tool.Back:Open(1);break;
        case Tool.Pin:item.pinnedMenu=!item.pinnedMenu;Open(item.pinnedMenu?1:0);break;
        case Tool.Transparency:Open(2);break;
        case Tool.Split:PickSecond(null);break;
        case Tool.Minimize:
          Park(item,0,0,Size.Empty);
          Release();break;
        case Tool.Maximize:Position(h,new Rect(),true);Release();break;
        case Tool.CloseWindow:
          // The app stays available in Recents, without a floating bubble.
          // Desktop caption and explicit Close actions remain independent.
          if(!item.desk&&ShowWindowAsync(h,6)){
            item.leaving=DateTime.UtcNow.AddSeconds(2).Ticks;
            Release();
          }
          break;
      }
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      g.ScaleTransform((float)scale,(float)scale);
      using(var pen=new Pen(Ink,1.85f))
      using(var blue=new SolidBrush(Accent))
      using(var neutral=new SolidBrush(Ink)){
        pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
        if(mode==0){
          using(var r=RoundBox(new Rectangle(21,9,44,4),2))g.FillPath(blue,r);
          return;
        }
        if(mode==2){
          g.DrawLines(pen,new Point[]{new Point(27,16),new Point(19,24),new Point(27,32)});
          if(failed){
            using(var font=new Font("Segoe UI",13,FontStyle.Regular,GraphicsUnit.Pixel))g.DrawString("Прозрачность недоступна",font,neutral,44,14);
            return;
          }
          float x=54+166*((item==null?255:item.alpha)-64)/191f;
          using(var track=new Pen(Color.FromArgb(65,Ink),5))
          using(var filled=new Pen(Accent,5)){
            track.StartCap=track.EndCap=filled.StartCap=filled.EndCap=LineCap.Round;
            g.DrawLine(track,54,24,220,24);g.DrawLine(filled,54,24,x,24);
            g.FillEllipse(blue,x-8,16,16,16);
          }
          return;
        }
        // Six equally spaced touch targets, including the pin and the split-view picker.
        g.ScaleTransform(Width/(float)(312*scale),1);
        using(var pin=new GraphicsPath()){
          pin.AddLines(new[]{new Point(19,15),new Point(33,15),new Point(31,15),new Point(31,22),
            new Point(35,27),new Point(17,27),new Point(21,22),new Point(21,15)});
          pin.CloseFigure();
          if(item!=null&&item.pinnedMenu)g.FillPath(blue,pin);
          using(var outline=new Pen(item!=null&&item.pinnedMenu?Accent:Ink,1.85f)){
            outline.LineJoin=LineJoin.Round;outline.EndCap=LineCap.Round;
            g.DrawPath(outline,pin);g.DrawLine(outline,26,27,26,34);
          }
        }
        g.DrawEllipse(pen,68,14,20,20);g.FillPie(neutral,68,14,20,20,90,180);
        using(var r=RoundBox(new Rectangle(119,15,22,18),3))g.DrawPath(pen,r);
        g.DrawLine(pen,130,15,130,33);
        g.DrawLine(pen,173,29,191,29);
        using(var r=RoundBox(new Rectangle(225,15,18,18),3))g.DrawPath(pen,r);
        g.DrawLine(pen,279,17,293,31);g.DrawLine(pen,293,17,279,31);
      }
    }
  }
  sealed partial class IconTray:PopupControl {
    List<Popup> list=new List<Popup>();
    bool expanded,located;
    int page,slots,revision;
    DateTime deadline;
    Popup pressed;
    public IconTray(){AccessibleName="Свёрнутые окна";}
    public void Clear(){CancelGesture();list.Clear();expanded=false;page=0;Release();}
    public void Attach(List<Popup> rows){
      if(finger!=-1){
        if((pressed==null||rows.Contains(pressed))&&work==Available(rows[0].hwnd)){CheckHold();return;}
        CancelGesture();
      }else if(singleDrag||ShowingTarget)CancelGesture();
      if(iconVersion!=revision){revision=iconVersion;Invalidate();}
      var first=rows[0];
      var area=Available(first.hwnd);
      if(area.Width<180||area.Height<130){Conceal();return;}
      bool changed=list.Count!=rows.Count||work!=area||!OnScreen||light!=lightPopup;
      if(!changed)for(int i=0;i<rows.Count;i++)if(list[i]!=rows[i]){changed=true;break;}
      if(expanded&&(rows.Count<2||DateTime.UtcNow>deadline)){
        page=0;expanded=false;changed=true;
      }
      if(!changed)return;
      Prepare(first,area);list=rows;Arrange();
    }
    void Arrange(){
      int h=U(58);
      slots=Math.Max(1,Math.Min(8,(work.Width-U(108))/h));
      bool paging=list.Count>slots;
      int pages=(list.Count+slots-1)/slots;
      page=Limit(page,0,pages-1);
      int w=expanded?(Math.Min(slots,list.Count-page*slots)+(paging?1:0))*h:h;
      bool right=!located||Left+Width/2>=work.Left+work.Width/2;
      int x=located?Left+(right?Width-w:0):work.Right-w-U(14);
      int y=located?Top:work.Top+work.Height/3;
      x=Limit(x,work.Left+U(12),work.Right-w-U(12));
      y=Limit(y,work.Top+U(38),work.Bottom-h-U(12));
      Locate(new Rectangle(x,y,w,h),true);located=true;
      Invalidate();
    }
    Popup Hit(Point p){
      int index=expanded?(p.X-Left)/U(58):0;
      if(index>=slots||index<0)return null;
      index+=expanded?page*slots:0;
      return index<list.Count?list[index]:null;
    }
    protected override void Gesture(int phase,Point pt){
      if(phase==0){initial=Bounds;pressed=Hit(pt);downTick=Environment.TickCount;shifting=false;return;}
      if(phase==3){CancelGesture();return;}
      CheckHold();
      if(moved){TrackDrag(phase,pt);return;}
      if(ShowingTarget){if(phase==2)CancelGesture();return;}
      if(phase!=2||!Bounds.Contains(pt)||pressed!=Hit(pt))return;
      if(list.Count>1&&!expanded){
        expanded=true;page=0;deadline=DateTime.UtcNow.AddSeconds(6);Arrange();return;
      }
      if(pressed==null){
        page=(page+1)%((list.Count+slots-1)/slots);
        deadline=DateTime.UtcNow.AddSeconds(6);Arrange();return;
      }
      if(!Unpark(pressed))return;
      expanded=false;page=0;Conceal();
    }
    protected override void OnPaint(PaintEventArgs e){
      if(!System.Threading.Monitor.TryEnter(modeGate))return;
      try{
        var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
        g.InterpolationMode=InterpolationMode.HighQualityBicubic;
        g.ScaleTransform((float)scale,(float)scale);
        int startIndex=expanded?page*slots:0;
        int n=Math.Min(expanded?slots:1,list.Count-startIndex);
        for(int i=0;i<n;i++){
          if(singleDrag&&list[startIndex+i]==pressed)continue;
          var img=list[startIndex+i].icon;
          if(img!=null)g.DrawImage(img,i*58+10,10,38,38);
        }
        if(list.Count>1&&!expanded){
          using(var b=new SolidBrush(Color.FromArgb(41,113,241)))
          using(var f=new Font("Segoe UI",11,FontStyle.Bold,GraphicsUnit.Pixel))
          using(var format=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
            var dot=new RectangleF(32,5,19,19);
            g.FillEllipse(b,dot);g.DrawString(list.Count.ToString(),f,Brushes.White,dot,format);
          }
        }
        if(expanded&&list.Count>slots){
          int center=n*58+29;
          using(var pen=new Pen(Ink,2))g.DrawLines(pen,new Point[]{new Point(center-4,21),new Point(center+4,29),new Point(center-4,37)});
        }
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
  }
}
