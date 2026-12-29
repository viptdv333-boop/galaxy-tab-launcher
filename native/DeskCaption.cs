using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

partial class TabletPanel {
  // The external caption does not replace an app's own title bar or its tabs.
  // Keep its full touch height above the client even after a snap.
  // ±1 halves, ±2 upper quarters, ±3 lower quarters. The sign selects the side.
  static readonly int[] DeskSlots={0,-1,1,-2,2,-3,3};
  static Rectangle DeskTarget(Rectangle area,int side,double unit){
    int gap=(int)Math.Round(unit*5),top=area.Top+(int)Math.Round(70*unit),mid=area.Left+area.Width/2;
    int bottom=area.Bottom-gap;
    if(Math.Abs(side)>=2){
      int bar=(int)Math.Round(unit*42);
      int center=(top-bar+area.Bottom)/2;
      if(Math.Abs(side)==2)bottom=center-gap;
      else top=center+gap+bar;
    }
    return Rectangle.FromLTRB(side>0?mid+gap:area.Left+gap,top,
      side<0?mid-gap:area.Right-gap,bottom);
  }
  static bool CanTile(Rectangle box,double dpi){
    return box.Width>=Math.Round(248*dpi)&&box.Height>=Math.Round(165*dpi);
  }
  static int? DeskEdge(Point start,Point pt,Rectangle area,double dpi){
    if(!area.Contains(pt))return null;
    int dx=pt.X-start.X,dy=pt.Y-start.Y;
    if(Math.Max(Math.Abs(dx),Math.Abs(dy))<32*dpi)return null;
    int side=pt.X<area.Left+36*dpi?-1:pt.X>=area.Right-36*dpi?1:0;
    bool up=pt.Y<=area.Top+27*dpi,down=pt.Y>=area.Bottom-29*dpi;
    int near=pt.X<=area.Left+84*dpi?-1:pt.X>=area.Right-84*dpi?1:0;
    if(near!=0&&(up||down))return near*(up?2:3);
    if(up&&dy<0)return 0;
    if(side!=0&&pt.Y<area.Top+72*dpi&&dy< -32*dpi)return 2*side;
    if(side!=0&&pt.Y>=area.Bottom-72*dpi&&dy>32*dpi)return 3*side;
    if(side!=0&&side*dx>=58*dpi)return side;
    return null;
  }
  static Rectangle Relocate(Rectangle frame,Rectangle oldWork,Rectangle newWork,double ratio){
    int w=Math.Min(newWork.Width,Math.Max(1,(int)Math.Round(frame.Width*ratio)));
    int h=Math.Min(newWork.Height,Math.Max(1,(int)Math.Round(frame.Height*ratio)));
    double x=(double)(frame.Left-oldWork.Left)/Math.Max(1,oldWork.Width-frame.Width);
    double y=(double)(frame.Top-oldWork.Top)/Math.Max(1,oldWork.Height-frame.Height);
    return new Rectangle(newWork.Left+Limit((int)Math.Round(x*(newWork.Width-w)),0,newWork.Width-w),
      newWork.Top+Limit((int)Math.Round(y*(newWork.Height-h)),0,newWork.Height-h),w,h);
  }
  static bool Nearby(Rectangle a,Rectangle b){
    return Math.Abs(a.X-b.X)<4&&Math.Abs(a.Y-b.Y)<4&&Math.Abs(a.Width-b.Width)<4&&Math.Abs(a.Height-b.Height)<4;
  }
  // Keep the position in physical pixels for this live window, including the
  // pre-snap size. A change of monitor, orientation or DPI needs a remap.
  sealed class DeskPlacement {
    readonly Rectangle frame,restore,area;
    readonly double scale;
    public DeskPlacement(Popup p):this(p,p.Frame()){}
    public DeskPlacement(Popup p,Rectangle original):this(p,original,Available(p.hwnd),Math.Max(1,GetDpiForWindow(p.hwnd)/96.0)){}
    public DeskPlacement(Popup p,Rectangle original,Rectangle work,double dpi){
      frame=original;restore=p.restore;area=work;scale=dpi;
    }
    public bool Matches(Popup p,Rectangle box,Rectangle work,double dpi){
      return frame==box&&restore==p.restore&&area==work&&scale==dpi;
    }
    Rectangle Map(Rectangle box,Rectangle dest,double dpi){
      if(box.IsEmpty)return box;
      if(dest==area&&dpi==scale&&area.Contains(box)&&box.Top>=area.Top+Math.Round(70*dpi))return box;
      foreach(int side in DeskSlots)
        if(Nearby(box,DeskTarget(area,side,scale))&&CanTile(DeskTarget(dest,side,dpi),dpi))return DeskTarget(dest,side,dpi);
      return Relocate(box,DeskTarget(area,0,scale),DeskTarget(dest,0,dpi),dpi/scale);
    }
    public bool Read(Rectangle dest,double dpi,out Rect target,out Rectangle prior){
      target=new Rect();prior=Rectangle.Empty;
      if(frame.IsEmpty||area.IsEmpty||dest.Width<248*dpi||dest.Height<235*dpi)return false;
      var box=Map(frame,dest,dpi);prior=Map(restore,dest,dpi);
      target=new Rect{l=box.Left,t=box.Top,r=box.Right,b=box.Bottom};
      return box.Width>0&&box.Height>0;
    }
  }
  // A transparent, non-activating target never owns the finger or covers the dock.
  sealed class DeskHint:PopupControl {
    protected override CreateParams CreateParams{get{var p=base.CreateParams;p.ExStyle|=0x20;return p;}}
    public DeskHint(){AccessibleName="Предпросмотр положения окна";Opacity=.27;}
    protected override void Gesture(int phase,Point pt){}
    public void DrawTarget(Rectangle box,double unit,bool bright){
      if(OnScreen&&Bounds==box&&scale==unit&&bright==light)return;
      scale=unit;light=bright;BackColor=bright?Color.FromArgb(35,105,240):Color.FromArgb(116,182,255);
      Size=box.Size;
      using(var path=RoundBox(ClientRectangle,U(18)))Region=new Region(path);
      Locate(box,false);
    }
    protected override void OnPaint(PaintEventArgs e){
      e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
      using(var path=RoundBox(ClientRectangle,U(18)))
      using(var pen=new Pen(Color.White,U(6)))e.Graphics.DrawPath(pen,path);
    }
  }
  sealed class DeskCaption:PopupControl {
    DeskHint hint;
    int? target;
    DateTime reveal;
    bool detached;
    Rectangle expected,rollback;
    DateTime checkSize;
    void ApplyTile(Rectangle box,Rectangle previous){
      // Cross-process window positioning completes asynchronously. Some apps
      // enforce a larger minimum and would spill into the adjacent tile or dock.
      rollback=previous;expected=box;checkSize=DateTime.UtcNow.AddMilliseconds(230);
      Place(box);AlignBar(box);
      if(border!=null)border.Attach(item,box,work);
    }
    public bool HintVisible{get{return hint!=null&&hint.OnScreen;}}
    void ResetHint(){
      target=null;
      if(hint!=null)hint.Conceal();
    }
    protected override void Dispose(bool disposing){
      if(disposing&&hint!=null){hint.Dispose();hint=null;}
      base.Dispose(disposing);
    }
    bool Docked(Rectangle box){return Array.Exists(DeskSlots,n=>Nearby(box,Snap(n)));}
    void Preview(){
      if(!target.HasValue||DateTime.UtcNow<reveal||HintVisible)return;
      var r=Snap(target.Value);
      if(target.Value==0)r=work;
      else r=Rectangle.FromLTRB(r.Left,r.Top-U(42),r.Right,r.Bottom);
      if(hint==null)hint=new DeskHint();
      hint.DrawTarget(r,scale,light);
    }
    void TrackTarget(Point pt){
      int? slot=DeskEdge(start,pt,work,scale);
      if(slot.HasValue&&!CanTile(Snap(slot.Value),scale))slot=null;
      if(target!=slot){
        ResetHint();target=slot;
        // A quick flick to the side retains the existing return tab.
        reveal=DateTime.UtcNow.AddMilliseconds(Math.Abs(slot.GetValueOrDefault())==1?320:0);
      }
      Preview();
    }
    void FinishTile(int slot){
      ResetHint();pressed=-1;
      if(slot==0){
        var prior=new DeskPlacement(item,initial);
        if(Position(item.hwnd,new Rect(),true)){
          item.fullscreen=prior;Release();
        }else Place(initial);
        return;
      }
      if(!Docked(initial))item.restore=initial;
      ApplyTile(Snap(slot),initial);
    }
    int pressed=-1,revision,corner;
    bool resizing,compactDrag;
    bool filled;
    DateTime lastTap;
    Point prior;
    public DeskCaption(){AccessibleName="Управление окном DeX";}
    public override void Release(){ResetHint();expected=Rectangle.Empty;pressed=-1;lastTap=DateTime.MinValue;base.Release();}
    public void Attach(Popup p,Rectangle box,Rectangle area){
      if(finger!=-1&&p==item&&work==area){Preview();return;}
      if(finger!=-1)Release();
      if(target.HasValue)ResetHint();
      if(work!=area)expected=Rectangle.Empty;
      bool fresh=Prepare(p,area);
      if(!expected.IsEmpty&&DateTime.UtcNow>=checkSize){
        var goal=expected;expected=Rectangle.Empty;
        if((box.Width>goal.Width+U(4)||box.Height>goal.Height+U(4))&&
           work.Contains(rollback)&&Math.Abs(box.Top-goal.Top)<=U(5)&&Math.Abs(box.Left-goal.Left)<=U(5)){
          Place(rollback);box=rollback;
        }
      }
      // Windows can maximize the app from its own title bar, bypassing ours.
      if(p.lastDesk==null||!p.lastDesk.Matches(p,box,area,scale))
        p.lastDesk=new DeskPlacement(p,box,area,scale);
      if(fresh)p.LoadIcon();
      if(revision!=iconVersion){revision=iconVersion;Invalidate();}
      AlignBar(box);
    }
    Rectangle Snap(int side){return DeskTarget(work,side,scale);}
    void AlignBar(Rectangle box){
      bool full=Nearby(box,Snap(0));
      if(filled!=full){filled=full;Invalidate();}
      int w=Math.Min(work.Width,Math.Max(U(248),box.Width));
      int left=Limit(box.Left,work.Left,work.Right-w);
      var bounds=new Rectangle(left,Limit(box.Top-U(42),work.Top+U(24),work.Bottom-U(42)),w,U(42));
      if(bounds.Size!=Size||Region==null){
        Size=bounds.Size;
        using(var path=RoundBox(ClientRectangle,U(12))){
          var r=new Region(path);r.Union(new Rectangle(0,Height/2,Width,Height-Height/2));Region=r;
        }
      }
      Locate(bounds,false);
    }
    int Hit(Point p){
      if(!Bounds.Contains(p))return -1;
      if(p.X-Left<U(66))return 1;
      int dx=Right-1-p.X;
      return dx<U(44)*4?5-dx/U(44):0;
    }
    public void Tile(int side){
      if(!Valid()||!item.desk)return;
      var now=item.Frame();var target=Snap(side);
      if(!CanTile(target,scale))return;
      if(Nearby(now,target)&&!item.restore.IsEmpty)target=item.restore;
      else if(!Docked(now))item.restore=now;
      ApplyTile(target,now);
    }
    protected override void Gesture(int phase,Point pt){
      if(!Valid()||!item.desk){Release();return;}
      if(phase==0){
        ResetHint();expected=Rectangle.Empty;initial=item.Frame();pressed=Hit(pt);
        compactDrag=pressed>0&&Width<U(66+176+56);
        detached=(pressed==0||compactDrag)&&Docked(initial)&&!item.restore.IsEmpty&&work.Contains(item.restore);
        // A tap still belongs to the control. A drag near either upper
        // corner belongs to the frame, even if it begins over the close icon.
        corner=pt.Y-Top<U(24)?(pt.X-Left<U(23)?-1:Right-pt.X<=U(23)?1:0):0;
        resizing=false;
        if(pressed!=1)options.Release();
        Invalidate();return;
      }
      if(phase==3){
        ResetHint();
        if((pressed==0||resizing)&&moved){
          Place(initial);AlignBar(initial);
          if(border!=null)border.Attach(item,initial,work);
        }
        pressed=-1;lastTap=DateTime.MinValue;Invalidate();return;
      }
      if(corner!=0&&moved){
        if(!resizing){
          resizing=true;pressed=-1;lastTap=DateTime.MinValue;
          if(options!=null)options.Release();
          Invalidate();
        }
        var resized=ResizeFrom(pt,corner,-1);
        Place(resized);AlignBar(resized);
        if(border!=null)border.Attach(item,resized,work);
        return;
      }
      // The narrowest caption has 6 DIP of blank space. Let a finger start
      // a move over a button too. A stationary tap still invokes that button.
      if(compactDrag&&pressed>0&&moved){
        pressed=0;options.Release();Invalidate();
      }
      if(pressed==0&&moved){
        lastTap=DateTime.MinValue;
        TrackTarget(pt);
        if(phase==2){
          if(target.HasValue&&HintVisible){FinishTile(target.Value);return;}
          ResetHint();
          if(Tuck(item,start,pt,initial,work,scale)){Release();return;}
        }
        var box=detached?item.restore:initial;
        // Keep the same relative grip even when a tile returns to its floating size.
        int anchor=start.X-initial.Left;
        if(detached){
          int offset=(int)Math.Round(anchor*(double)box.Width/Math.Max(1,initial.Width));
          anchor=compactDrag||box.Width<U(298)?Limit(offset,0,box.Width):Limit(offset,U(66),box.Width-U(176));
        }
        box.X=Limit(pt.X-anchor,work.Left,work.Right-box.Width);
        box.Y=Limit(initial.Y+pt.Y-start.Y,work.Top+U(70),work.Bottom-box.Height);
        Place(box);AlignBar(box);
        if(border!=null)border.Attach(item,box,work);
        if(phase==2)pressed=-1;
        return;
      }
      if(phase!=2)return;
      int hit=pressed;pressed=-1;Invalidate();
      if(moved||hit!=Hit(pt))return;
      if(hit!=0)lastTap=DateTime.MinValue;
      switch(hit){
        case 0:
          if((DateTime.UtcNow-lastTap).TotalMilliseconds<440&&Math.Abs(prior.X-pt.X)<U(35)&&Math.Abs(prior.Y-pt.Y)<U(24)){
            lastTap=DateTime.MinValue;Tile(0);
          }else{lastTap=DateTime.UtcNow;prior=pt;}
          break;
        case 1:options.Toggle(item,work);break;
        case 2:if(ShowWindowAsync(item.hwnd,6))Release();break;
        case 3:Tile(0);break;
        case 4:Position(item.hwnd,new Rect(),true);Release();break;
        case 5:item.ResetOpacity();PostClose(item.hwnd,0x10,IntPtr.Zero,IntPtr.Zero);Release();break;
      }
    }
    protected override void OnPaint(PaintEventArgs e){
      if(!System.Threading.Monitor.TryEnter(modeGate)){Invalidate();return;}
      try{
        var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
        g.InterpolationMode=InterpolationMode.HighQualityBicubic;
        g.ScaleTransform((float)scale,(float)scale);
        float w=(float)(Width/scale);
        using(var pen=new Pen(Ink,1.75f)){
          pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
          if(pressed>0)using(var fill=new SolidBrush(pressed==5?Color.FromArgb(224,67,70):Color.FromArgb(35,Ink)))
            g.FillEllipse(fill,pressed==1?30:w-(6-pressed)*44+4,3,36,36);
          if(item!=null&&item.icon!=null)g.DrawImage(item.icon,11,9,24,24);
          g.DrawLines(pen,new Point[]{new Point(43,19),new Point(48,24),new Point(53,19)});
          g.TranslateTransform(w-154,21);
          g.DrawLine(pen,-7,4,7,4);
          g.TranslateTransform(44,0);
          if(filled){
            g.DrawRectangle(pen,-7,-4,11,11);
            g.DrawLines(pen,new[]{new Point(-4,-7),new Point(7,-7),new Point(7,4)});
          }else{
            g.DrawLine(pen,-7,7,7,-7);g.DrawLine(pen,-7,7,-7,1);g.DrawLine(pen,-7,7,-1,7);
            g.DrawLine(pen,7,-7,7,-1);g.DrawLine(pen,7,-7,1,-7);
          }
          g.TranslateTransform(44,0);
          for(int i=0;i<4;i++){g.DrawLines(pen,new[]{new Point(-7,-2),new Point(-7,-7),new Point(-2,-7)});g.RotateTransform(90);}
          g.TranslateTransform(44,0);
          if(pressed==5)pen.Color=Color.White;
          g.DrawLine(pen,-6,-6,6,6);g.DrawLine(pen,6,-6,-6,6);
        }
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
  }
  sealed class DeskOptions:PopupControl {
    int pressed=-1;
    bool slider,failed;
    byte prior;
    DateTime deadline;
    string destination;
    int Count{get{return destination==null?4:5;}}
    public DeskOptions(){AccessibleName="Параметры окна DeX";}
    public override void Release(){slider=failed=false;pressed=-1;destination=null;base.Release();}
    public void Toggle(Popup p,Rectangle area){
      if(OnScreen){Release();return;}
      Prepare(p,area);
      var here=Screen.FromHandle(p.hwnd);
      var screens=Screen.AllScreens;
      int i=Array.FindIndex(screens,s=>s.DeviceName==here.DeviceName);
      if(screens.Length>1&&i>=0)destination=screens[(i+1)%screens.Length].DeviceName;
      ShowPage(false);
    }
    void ShowPage(bool opacity){
      slider=opacity;failed=false;
      deadline=DateTime.UtcNow.AddSeconds(7);AlignMenu();Invalidate();
    }
    void AlignMenu(){
      int w=U(264),h=U(slider?56:Count*48+12);
      int x=Limit(caption.Left+U(4),work.Left+U(4),work.Right-U(4)-w);
      int y=Limit(caption.Bottom+U(3),work.Top+U(22),work.Bottom-U(5)-h);
      if(Size!=new Size(w,h)||Region==null){
        Size=new Size(w,h);
        using(var r=RoundBox(ClientRectangle,U(19)))Region=new Region(r);
      }
      Locate(new Rectangle(x,y,w,h),false);
    }
    public void Sync(Popup p,Rectangle area){
      if(!OnScreen)return;
      if(item!=p||!Valid()||area!=work||(finger==-1&&DateTime.UtcNow>=deadline)){Release();return;}
      if(finger<0){Prepare(p,area);AlignMenu();}
    }
    int Hit(Point pt){
      if(!Bounds.Contains(pt))return -1;
      if(slider)return pt.X<Left+U(48)?10:11;
      int y=pt.Y-Top-U(6);
      return y<0||y>=Count*U(48)?-1:y/U(48);
    }
    void Transfer(){
      if(!Valid()||destination==null)return;
      var other=Array.Find(Screen.AllScreens,s=>s.DeviceName==destination);
      if(other==null||Screen.FromHandle(item.hwnd).DeviceName==destination)return;
      var area=other.WorkingArea;
      var monitor=MonitorAt(new Point(area.Left+area.Width/2,area.Top+area.Height/2),2);
      var info=new Monitor{size=System.Runtime.InteropServices.Marshal.SizeOf(typeof(Monitor))};
      if(!GetMonitorInfo(monitor,ref info))return;
      if(dock!=IntPtr.Zero)area=Rectangle.Intersect(area,Rectangle.FromLTRB(area.Left,area.Top,area.Right,DockTop(monitor,info.bounds)));
      uint x,y;double targetScale=scale;
      if(MonitorDpi(monitor,0,out x,out y)==0&&x>0)targetScale=Math.Max(1,x/96.0);
      var source=DeskTarget(work,0,scale);var target=DeskTarget(area,0,targetScale);
      if(target.Width<210*targetScale||target.Height<130*targetScale)return;
      var current=item.Frame();
      var next=Relocate(current,source,target,targetScale/scale);
      foreach(int pos in DeskSlots)if(Nearby(current,DeskTarget(work,pos,scale))&&CanTile(DeskTarget(area,pos,targetScale),targetScale))next=DeskTarget(area,pos,targetScale);
      item.restore=Rectangle.Empty;Place(next);
    }
    [System.Runtime.InteropServices.DllImport("user32.dll",EntryPoint="MonitorFromPoint")]
    static extern IntPtr MonitorAt(Point p,int flag);
    [System.Runtime.InteropServices.DllImport("shcore.dll",EntryPoint="GetDpiForMonitor")]
    static extern int MonitorDpi(IntPtr h,int kind,out uint x,out uint y);
    protected override void Gesture(int phase,Point pt){
      if(!Valid()||!item.desk){Release();return;}
      if(phase==0){pressed=Hit(pt);prior=item.alpha;Invalidate();return;}
      if(phase==3){
        if(pressed==11)item.Fade(prior);
        pressed=-1;Invalidate();return;
      }
      if(pressed==11){
        failed=!item.Fade((byte)Limit(64+(pt.X-Left-U(62))*191/U(178),64,255));
        deadline=DateTime.UtcNow.AddSeconds(7);Invalidate();return;
      }
      if(phase!=2)return;
      int hit=pressed;pressed=-1;Invalidate();
      if(hit<0||hit!=Hit(pt)||moved)return;
      if(hit==10){ShowPage(false);return;}
      if(hit==2){ShowPage(true);return;}
      if(hit==3){
        if(GetForegroundWindow()==item.hwnd&&!IsIconic(item.hwnd))
          Console.WriteLine("corner deskpick "+item.hwnd.ToInt64()+"-"+item.pid);
      }else if(hit==4)Transfer();
      else caption.Tile(hit==0?-1:1);
      Release();
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      g.ScaleTransform((float)scale,(float)scale);
      using(var pen=new Pen(Ink,1.7f))
      using(var text=new SolidBrush(Ink))
      using(var accent=new SolidBrush(Accent))
      using(var font=new Font("Segoe UI",14,FontStyle.Regular,GraphicsUnit.Pixel))
      using(var format=new StringFormat{LineAlignment=StringAlignment.Center,Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap}){
        pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
        if(slider){
          g.DrawLines(pen,new[]{new Point(28,21),new Point(21,28),new Point(28,35)});
          if(failed){g.DrawString("Прозрачность недоступна",font,text,new RectangleF(49,0,210,56),format);return;}
          float x=62+178*((item==null?255:item.alpha)-64)/191f;
          using(var track=new Pen(Color.FromArgb(65,Ink),5))
          using(var fill=new Pen(Accent,5)){
            track.StartCap=track.EndCap=fill.StartCap=fill.EndCap=LineCap.Round;
            g.DrawLine(track,62,28,240,28);g.DrawLine(fill,62,28,x,28);g.FillEllipse(accent,x-9,19,18,18);
          }
          return;
        }
        string[] labels={"Закрепить слева","Закрепить справа","Прозрачность","На другой рабочий стол","На другой экран"};
        using(var edge=RoundBox(new Rectangle(1,1,262,Count*48+10),18))
        using(var line=new Pen(Color.FromArgb(42,Ink),1))g.DrawPath(line,edge);
        for(int i=0;i<Count;i++){
          int y=i*48+30;
          if(pressed==i)using(var b=new SolidBrush(Color.FromArgb(26,Ink)))
            using(var path=RoundBox(new Rectangle(6,y-22,252,44),16))g.FillPath(b,path);
          if(i<2){
            using(var r=RoundBox(new Rectangle(18,y-8,21,16),3))g.DrawPath(pen,r);
            g.FillRectangle(accent,i==0?21:30,y-5,6,10);
          }else if(i==2){
            g.DrawEllipse(pen,19,y-9,18,18);g.FillPie(text,19,y-9,18,18,90,180);
          }else if(i==3){
            using(var r=RoundBox(new Rectangle(17,y-10,17,13),2))g.DrawPath(pen,r);
            g.FillRectangle(accent,23,y-4,17,13);
            using(var mark=new Pen(Color.White,1.6f)){
              g.DrawLine(mark,27,y+2,36,y+2);
              g.DrawLines(mark,new[]{new Point(33,y-1),new Point(36,y+2),new Point(33,y+5)});
            }
          }else{
            g.DrawRectangle(pen,18,y-9,20,15);g.DrawLine(pen,24,y+10,32,y+10);
            g.DrawLine(pen,24,y-2,32,y-2);
            g.DrawLines(pen,new[]{new Point(29,y-5),new Point(32,y-2),new Point(29,y+1)});
          }
          g.DrawString(labels[i],font,text,new RectangleF(55,y-24,199,48),format);
        }
      }
    }
  }
}
