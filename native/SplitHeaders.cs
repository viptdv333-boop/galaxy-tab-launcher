using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Runtime.InteropServices;

partial class TabletPanel {
  // Only the currently displayed layout owns controls. Use the divider's UI
  // thread and refresh cadence, even when several groups are in Recents.
  static readonly PaneHeader[] paneHeaders=new PaneHeader[3];
  static FullMenu fullMenu;
  internal static void ToggleFullMenu(IntPtr target,int pid,Rectangle screen,double dpi){
    if(!System.Threading.Monitor.TryEnter(modeGate))return;
    try{
      if(fullMenu==null)fullMenu=new FullMenu();
      fullMenu.Toggle(target,pid,screen,dpi);
    }finally{System.Threading.Monitor.Exit(modeGate);}
  }
  internal static void HideFullMenu(){
    if(fullMenu!=null)fullMenu.Release();
  }
  static void SyncFullMenu(){
    if(fullMenu!=null&&fullMenu.Open)fullMenu.RefreshTarget();
  }
  // The top strip, HID notifications and controls run on the same STA.
  // Use a generation to avoid dismissing a new menu on delayed Back.
  sealed class FullMenu:PopupControl{
    IntPtr target;
    int pid,opened;
    public volatile int generation;
    public bool Open{get{return generation%2!=0;}}
    public override void Release(){
      if(Open)generation++;
      target=IntPtr.Zero;
      base.Release();
    }
    bool Active(){
      return TouchEdge.Header&&TouchEdge.HeaderMenu&&target!=IntPtr.Zero&&
        GetForegroundWindow()==target&&Owned(target,pid)&&IsWindowEnabled(target)&&
        TouchEdge.FullApp(target,work,scale);
    }
    public void Toggle(IntPtr h,int owner,Rectangle screen,double dpi){
      bool dismiss=Open&&h==target&&owner==pid;
      Release();
      if(dismiss)return;
      target=h;pid=owner;work=screen;scale=dpi;
      if(!Active()||screen.Width<U(168)){Release();return;}
      AccessibleName="Разделить экран, открыть во всплывающем окне, свернуть";
      light=lightPopup;BackColor=Surface;
      opened=Environment.TickCount;
      Locate(new Rectangle(screen.Left+(screen.Width-U(168))/2,screen.Top+U(14),U(168),U(48)),true);
      generation++;Invalidate();
    }
    public void RefreshTarget(){
      if(!Active()||(finger<0&&unchecked((uint)(Environment.TickCount-opened))>=6000)){
        Release();return;
      }
      if(light!=lightPopup){light=lightPopup;BackColor=Surface;Invalidate();}
    }
    int ToolAt(Point pt){
      if(!Bounds.Contains(pt))return -1;
      return (pt.X-Left)*3/Width;
    }
    protected override void Gesture(int phase,Point pt){
      if(phase<2)return;
      int tool=ToolAt(pt);
      if(!Open||phase!=2||moved||tool<0||tool!=ToolAt(start)||!Active())return;
      IntPtr h=target;int owner=pid;
      Release();
      if(tool==2){ShowWindowAsync(h,6);return;}
      if(launcher>0)AllowSetForegroundWindow(launcher);
      Console.WriteLine((tool==0?"corner splitpick ":"corner popup ")+h.ToInt64()+"-"+owner);
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      g.ScaleTransform((float)scale,(float)scale);
      using(var pen=new Pen(Ink,1.9f)){
        pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
        using(var b=RoundBox(new Rectangle(18,15,20,18),3))g.DrawPath(pen,b);
        g.DrawLine(pen,28,15,28,33);
        using(var b=RoundBox(new Rectangle(74,15,15,13),2))g.DrawPath(pen,b);
        using(var fill=new SolidBrush(Surface))
        using(var b=RoundBox(new Rectangle(80,21,15,13),2)){
          g.FillPath(fill,b);g.DrawPath(pen,b);
        }
        g.DrawLine(pen,132,29,148,29);
      }
    }
  }
  static PaneHeader paneMenu;
  static bool DismissPaneMenu(){
    lock(modeGate){
      var menu=fullMenu;
      int serial=menu==null?0:menu.generation;
      if(serial%2!=0){
        menu.BeginInvoke((Action)(()=>{if(menu.generation==serial)menu.Release();}));
        return true;
      }
      var bar=paneMenu;
      if(bar==null||!bar.ValidGroup())return false;
      bar.BeginInvoke((Action)(()=>{lock(modeGate)if(paneMenu==bar)bar.Collapse();}));
      return true;
    }
  }
  static void SyncPaneHeaders(){
    var fg=GetForegroundWindow();
    TouchEdge.SplitArea=Rectangle.Empty;
    int count=0;
    Pair pair;
    var trio=visibleTrio;
    if(trio!=null&&trio.held<0&&Array.IndexOf(trio.windows,fg)>=0&&trio.Ready()){
      TouchEdge.SplitArea=Box(trio.work);
      for(int i=0;i<3;i++)BindHeader(count++,trio.windows[i],trio,Box(trio.box[i]),trio.dpi,fg);
    }else if(handle!=null&&handle.OnScreen&&!handle.Dragging&&links.TryGetValue(fg,out pair)&&pair.Current()){
      TouchEdge.SplitArea=Box(pair.work);
      var a=Box(pair.work);var b=a;
      if(pair.across){a.Width=pair.middle-pair.gap-a.Left;b=Rectangle.FromLTRB(pair.middle+pair.gap,b.Top,b.Right,b.Bottom);}
      else{a.Height=pair.middle-pair.gap-a.Top;b=Rectangle.FromLTRB(b.Left,pair.middle+pair.gap,b.Right,b.Bottom);}
      if(!pair.edge||pair.first==pair.large)BindHeader(count++,pair.first,pair,a,pair.scale,fg);
      if(!pair.edge||pair.second==pair.large)BindHeader(count++,pair.second,pair,b,pair.scale,fg);
    }
    for(int i=count;i<3;i++)if(paneHeaders[i]!=null&&paneHeaders[i].OnScreen)paneHeaders[i].Release();
  }
  static void BindHeader(int i,IntPtr h,object group,Rectangle bounds,double dpi,IntPtr fg){
    if(paneHeaders[i]==null)paneHeaders[i]=new PaneHeader();
    paneHeaders[i].Bind(h,group,bounds,dpi,fg);
  }
  // A user can decline a save prompt. Wait for actual disappearance before
  // removing the group or changing the survivor's size.
  static void EndMissingPair(Pair pair){
    ForgetPair(pair.first);
    foreach(var h in new[]{pair.first,pair.second}){
      if(!pair.MemberAlive(h))continue;
      floating.Remove(h);
      if(h==GetForegroundWindow()&&IsWindowEnabled(h)&&!IsIconic(h)&&!IsZoomed(h))
        Position(h,pair.work,true);
    }
  }
  // The compositor scales the source directly. No capture or image files.
  sealed class PaneLift:PopupControl {
    [StructLayout(LayoutKind.Sequential)]
    struct ThumbProps {
      public uint flags;
      public Rect destination,source;
      public byte opacity;
      public int visible,clientOnly;
    }
    [DllImport("dwmapi.dll")] static extern int DwmRegisterThumbnail(IntPtr dest,IntPtr src,out IntPtr token);
    [DllImport("dwmapi.dll")] static extern int DwmUpdateThumbnailProperties(IntPtr token,ref ThumbProps props);
    [DllImport("dwmapi.dll")] static extern int DwmUnregisterThumbnail(IntPtr token);
    IntPtr token;
    public bool Live{get{return token!=IntPtr.Zero;}}
    protected override CreateParams CreateParams{get{var p=base.CreateParams;p.ExStyle|=0x20;return p;}}
    protected override void Gesture(int phase,Point pt){}
    public PaneLift(IntPtr source,Rectangle pane,Rectangle area,double unit,bool bright){
      scale=unit;work=area;light=bright;
      BackColor=Accent;AccessibleName="Перенос окна";
      double fit=Math.Min(U(176)/(double)pane.Width,U(126)/(double)pane.Height);
      Size=new Size((int)Math.Round(pane.Width*fit)+U(6),(int)Math.Round(pane.Height*fit)+U(6));
      using(var path=RoundBox(ClientRectangle,U(10)))Region=new Region(path);
      if(DwmRegisterThumbnail(Handle,source,out token)!=0){token=IntPtr.Zero;return;}
      int pad=U(3);
      var props=new ThumbProps{flags=1|8,visible=1,destination=new Rect{l=pad,t=pad,r=Width-pad,b=Height-pad}};
      if(DwmUpdateThumbnailProperties(token,ref props)!=0)Unlink();
    }
    public void Follow(Point pt){
      if(!Live)return;
      int x=Limit(pt.X-Width/2,work.Left,work.Right-Width);
      int y=pt.Y-Height-U(24);
      if(y<work.Top)y=pt.Y+U(24);
      SetWindowPos(Handle,new IntPtr(-1),x,Limit(y,work.Top,work.Bottom-Height),0,0,0x51);
    }
    void Unlink(){
      if(Live){DwmUnregisterThumbnail(token);token=IntPtr.Zero;}
    }
    protected override void Dispose(bool disposing){if(disposing)Unlink();base.Dispose(disposing);}
  }

  static PaneHeader movingPane;
  sealed class PaneHeader:PopupControl {
    DeskHint hint;
    PaneLift lift;
    internal bool Highlighted{get{return hint!=null&&hint.OnScreen;}}
    internal bool Lifted{get{return lift!=null&&lift.Live&&lift.OnScreen;}}
    void ClearDrag(){
      if(movingPane==this)movingPane=null;
      if(hint!=null)hint.Conceal();
      if(lift!=null){lift.Dispose();lift=null;}
    }
    protected override void Dispose(bool disposing){
      if(disposing){
        ClearDrag();
        if(hint!=null){hint.Dispose();hint=null;}
      }
      base.Dispose(disposing);
    }
    bool Inside(Point point){return pane.Contains(point);}
    PaneHeader Destination(Point point){
      foreach(var h in paneHeaders){
        if(h!=null&&h!=this&&h.group==group&&h.OnScreen&&h.Inside(point)&&h.ValidGroup())return h;
      }
      return null;
    }
    void Track(int phase,Point pt){
      if(phase==3){ClearDrag();return;}
      if(movingPane!=null&&movingPane!=this)return;
      var pair=group as Pair;
      if(pair!=null&&pair.edge){ClearDrag();return;}
      var dest=Destination(pt);
      if(phase==2){
        bool commit=movingPane==this&&dest!=null;
        ClearDrag();
        if(!commit)return;
        if(pair!=null)pair.Swap();
        else{
          var trio=(Trio)group;
          trio.Swap(Array.IndexOf(trio.windows,target),Array.IndexOf(trio.windows,dest.target));
        }
        SyncPaneHeaders();
        return;
      }
      if(movingPane==null){
        if(paneMenu!=null)paneMenu.Collapse();
        movingPane=this;
        lift=new PaneLift(target,pane,Box(pair!=null?pair.work:((Trio)group).work),scale,light);
      }
      if(dest!=null){
        if(hint==null)hint=new DeskHint();
        var box=dest.pane;box.Inflate(-U(4),-U(4));
        hint.DrawTarget(box,scale,light);
      }else if(hint!=null)hint.Conceal();
      lift.Follow(pt);
    }
    internal IntPtr target;
    object group;
    IntPtr foreground;
    Rectangle pane;
    int pressed;
    DateTime expires;
    bool Expanded{get{return paneMenu==this;}}
    internal PaneHeader(){AccessibleName="Меню окна в разделённом экране";}
    public override void Release(){
      ClearDrag();
      if(Expanded)paneMenu=null;
      group=null;target=IntPtr.Zero;foreground=IntPtr.Zero;
      base.Release();
    }
    internal bool ValidGroup(){
      if(group==null||foreground!=GetForegroundWindow())return false;
      Pair p;
      if(links.TryGetValue(target,out p)&&p==group)
        return p.Current()&&(!p.edge||p.large==target)&&handle!=null&&handle.OnScreen&&!handle.Dragging;
      Trio t;
      return trios.TryGetValue(target,out t)&&t==group&&t==visibleTrio&&t.held<0&&t.Ready();
    }
    internal void Bind(IntPtr h,object layout,Rectangle area,double dpi,IntPtr fg){
      bool reset=group!=layout||h!=target||fg!=foreground||scale!=dpi||pane!=area;
      if(reset)Release();
      else if(finger<0&&movingPane==this)ClearDrag();
      target=h;group=layout;foreground=fg;pane=area;scale=dpi;
      if(area.Width<U(66)||area.Height<U(56)){Release();return;}
      if(Expanded&&finger<0&&DateTime.UtcNow>=expires)Collapse();
      if(reset||light!=lightPopup||!OnScreen){
        light=lightPopup;BackColor=Surface;Align();Invalidate();
      }
    }
    void Align(){
      // Leave the first 12 DIP free for the notification and settings shades.
      int w=U(Expanded?166:60),height=U(Expanded?48:16);
      int x=pane.Left+(pane.Width-w)/2;
      var area=group is Pair?Box(((Pair)group).work):Box(((Trio)group).work);
      x=Limit(x,area.Left+U(4),area.Right-w-U(4));
      int y=pane.Top+U(pane.Top==area.Top?12:2);
      Locate(new Rectangle(x,y,w,height),true);
      Invalidate();
    }
    internal void Collapse(){
      if(!Expanded)return;
      paneMenu=null;finger=-1;Align();
    }
    int Hit(Point p){return Expanded?1+Limit((p.X-Left)*3/Width,0,2):0;}
    protected override void Gesture(int phase,Point pt){
      if(!ValidGroup()){Release();return;}
      if(phase==0){
        if(movingPane!=null&&movingPane!=this){finger=-1;return;}
        pressed=Hit(pt);return;
      }
      if(pressed==0&&moved){Track(phase,pt);return;}
      if(phase!=2||moved||!Bounds.Contains(pt)||Hit(pt)!=pressed)return;
      if(!Expanded){
        if(paneMenu!=null)paneMenu.Collapse();
        paneMenu=this;expires=DateTime.UtcNow.AddSeconds(6);Align();return;
      }
      Collapse();
      if(pressed==3){
        PostClose(target,0x10,IntPtr.Zero,IntPtr.Zero);
        return;
      }
      var p=group as Pair;
      var t=group as Trio;
      Rect bounds=p!=null?p.work:t.work;
      if(pressed==1){
        int dx=(bounds.r-bounds.l)/5,dy=(bounds.b-bounds.t)/8;
        bounds.l+=dx;bounds.r-=dx;bounds.t+=dy;bounds.b-=dy;
      }
      if(!Position(target,bounds,pressed==2))return;
      if(p!=null){
        var other=p.first==target?p.second:p.first;
        ForgetPair(target);handle.Release();
        if(pressed==1&&p.MemberAlive(other))Position(other,p.work,false);
        floating.Remove(other);
      }else t.Reduce(Array.IndexOf(t.windows,target),false,true);
      if(pressed==1)BeginPopup(target);
      if(GetForegroundWindow()!=target)SetForegroundWindow(target);
      SetWindowPos(target,IntPtr.Zero,0,0,0,0,0x4013);
      Release();
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      g.ScaleTransform((float)scale,(float)scale);
      if(!Expanded){
        var color=target==foreground?(light?Color.FromArgb(32,103,232):Color.FromArgb(103,169,255)):
          (light?Color.FromArgb(129,133,143):Color.FromArgb(176,179,190));
        using(var mark=new Pen(color,4)){
          mark.StartCap=mark.EndCap=LineCap.Round;
          g.DrawLine(mark,12,8,48,8);
        }
        return;
      }
      using(var pen=new Pen(Ink,1.9f)){
        pen.LineJoin=LineJoin.Round;pen.StartCap=pen.EndCap=LineCap.Round;
        using(var b=RoundBox(new Rectangle(18,15,16,13),2))g.DrawPath(pen,b);
        using(var cover=new SolidBrush(Surface))
        using(var b=RoundBox(new Rectangle(24,21,15,12),2)){
          g.FillPath(cover,b);g.DrawPath(pen,b);
        }
        using(var b=RoundBox(new Rectangle(74,15,18,18),3))g.DrawPath(pen,b);
        g.DrawLine(pen,131,17,145,31);g.DrawLine(pen,145,17,131,31);
      }
    }
  }
}
