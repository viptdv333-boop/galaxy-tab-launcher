using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

// Only pairs explicitly chosen in Recents. Never persist HWNDs between sessions.
partial class TabletPanel {
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetPointerType(uint id,out uint type);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
  static readonly Dictionary<IntPtr,Pair> links=new Dictionary<IntPtr,Pair>();
  // Snapshots belong only to the running shell. Never infer a group from titles or proximity.
  sealed class RecentSplit {
    public string[] ids;
    public string axis,shape;
    public int[] cuts;
    public RecentSplit(string[] keys,bool across,string type,params double[] portions){
      ids=keys;axis=across?"x":"y";shape=type;cuts=Array.ConvertAll(portions,d=>(int)Math.Round(1000*d));
    }
  }
  static string SplitGroups(){
    var result=new List<RecentSplit>();
    lock(modeGate){
      foreach(var p in new HashSet<Pair>(links.Values))
        if(p.Available())result.Add(p.RecentView());
      foreach(var t in new HashSet<Trio>(trios.Values))
        if(t.Available())result.Add(t.RecentView());
    }
    return new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(result);
  }
  // Recheck membership under the same lock as divider updates. Restore all
  // minimized members before SyncTrio can interpret the first as a new pair.
  static bool ResumeSplit(string[] parts,IntPtr first){
    Pair p;Trio t;
    if(parts.Length==4&&links.TryGetValue(first,out p)&&p.Available()){
      var keys=p.RecentView().ids;
      return keys[0]==parts[2]&&keys[1]==parts[3]&&
        ((!IsIconic(p.first)&&!IsIconic(p.second))||p.Place(p.ratio));
    }
    if(parts.Length==5&&trios.TryGetValue(first,out t)&&t.Available()){
      var keys=t.RecentView().ids;
      return keys[0]==parts[2]&&keys[1]==parts[3]&&keys[2]==parts[4]&&(t.Ready()||t.Place());
    }
    return false;
  }
  static Divider handle;
  static EdgePane edgePane;
  static bool FitSplit(double ratio,int start,int track,int gap,int lo,int hi,int end,int tolerance,
      ref double minimum,ref double maximum,out double adjusted){
    double min=minimum,max=maximum;
    adjusted=ratio;
    if(track<=0)return false;
    double middle=start+Math.Round(track*ratio);
    if(lo>middle-gap+tolerance)min=Math.Max(min,(lo+gap-start)/(double)track);
    if(end>start+track+tolerance||hi<middle+gap-tolerance&&end>=start+track-tolerance)
      max=Math.Min(max,1-(end-hi+gap)/(double)track);
    adjusted=Math.Max(Math.Max(.22,min),Math.Min(Math.Min(.78,max),ratio));
    if(min>max||min>.78||max<.22||Math.Abs(adjusted-ratio)*track<=tolerance)return false;
    minimum=min;maximum=max;return true;
  }
  // Consume the first tap over the narrow preview. It must not click a control
  // in the application underneath while expanding that application.
  sealed class EdgePane:PopupControl {
    Pair attached;
    public EdgePane(){AccessibleName="Развернуть вторую область";Opacity=.12;BackColor=Color.Black;}
    public override void Release(){attached=null;base.Release();}
    public void Attach(Pair p){
      if(attached!=p)Release();
      attached=p;scale=p.scale;
      var w=p.work;
      if(p.across){if(p.ratio<.5)w.r=p.middle-p.gap;else w.l=p.middle+p.gap;}
      else{if(p.ratio<.5)w.b=p.middle-p.gap;else w.t=p.middle+p.gap;}
      Locate(Box(w),false);
    }
    protected override void Gesture(int phase,Point pt){
      var p=attached;Pair current;
      if(p==null||!p.edge||!p.Current()||!links.TryGetValue(p.first,out current)||current!=p||
        handle==null||!handle.OnScreen||handle.Dragging){Release();return;}
      if(phase!=2||moved||!Bounds.Contains(pt))return;
      p.FlipEdge();
      handle.UpdateEdge();
    }
  }
  static void ForgetPair(IntPtr h){
    ForgetTrio(h);
    Pair pair;
    if(!links.TryGetValue(h,out pair))return;
    links.Remove(pair.first);links.Remove(pair.second);
  }
  static bool StartPair(IntPtr first,IntPtr second,Rect work,string axis,int portion){
    if(((GetWindowLong(first,-20)|GetWindowLong(second,-20))&8)!=0)return false;
    var p=new Pair(first,second,work);
    if(axis!=null)p.across=axis=="x";
    if(!p.Ready())return false;
    var before=new Placement{length=Marshal.SizeOf(typeof(Placement))};
    var next=before;
    if(!GetWindowPlacement(first,ref before)||!GetWindowPlacement(second,ref next))return false;
    if(!p.Place(portion/1000.0)){
      // If the second app refuses the layout, don't strand the first at half width.
      before.flags|=4;next.flags|=4;
      if(p.Alive()){
        SetWindowPlacement(first,ref before);SetWindowPlacement(second,ref next);
      }
      return false;
    }
    EndPopup(first);EndPopup(second);
    ForgetPair(first);ForgetPair(second);
    links[first]=links[second]=p;
    return true;
  }
  sealed class Pair {
    public IntPtr first,second;
    int a,b;
    public Rect work;
    public bool across;
    public double ratio=.5;
    public bool edge{get{return ratio<.2||ratio>.8;}}
    public IntPtr large{get{return ratio>.5?first:second;}}
    public IntPtr small{get{return ratio>.5?second:first;}}
    public int gap;
    public float scale;
    public DateTime settled;
    double minimum,maximum=1;
    public int track{get{return across?work.r-work.l:work.b-work.t;}}
    public int start{get{return across?work.l:work.t;}}
    public int middle{get{return start+(int)Math.Round(track*ratio);}}
    public Pair(IntPtr first,IntPtr second,Rect work){
      this.first=first;this.second=second;this.work=work;
      GetWindowThreadProcessId(first,out a);GetWindowThreadProcessId(second,out b);
      across=work.r-work.l>=work.b-work.t;
      UpdateScale();
    }
    public void UpdateScale(){
      var reference=dock!=IntPtr.Zero&&MonitorFromWindow(dock,2)==MonitorFromWindow(first,2)?dock:first;
      scale=Math.Max(1f,GetDpiForWindow(reference)/96f);
      gap=(int)Math.Round(4*scale);
    }
    public bool MemberAlive(IntPtr h){return (h==first?Owned(first,a):h==second&&Owned(second,b))&&IsWindowVisible(h);}
    public bool Alive(){return MemberAlive(first)&&MemberAlive(second);}
    public RecentSplit RecentView(){return new RecentSplit(new[]{first.ToInt64()+"-"+a,second.ToInt64()+"-"+b},across,"row",ratio);}
    public bool Available(){return Ready()&&!IsZoomed(first)&&!IsZoomed(second);}
    public bool Ready(){return Alive()&&IsWindowEnabled(first)&&IsWindowEnabled(second);}
    public bool Current(){
      var fg=GetForegroundWindow();
      return (fg==first||fg==second)&&Ready()&&!IsIconic(first)&&!IsIconic(second)&&!IsZoomed(first)&&!IsZoomed(second);
    }
    public bool Place(double at){
      if(!Ready())return false;
      ratio=at<.17?.1:at>.83?.9:Math.Max(Math.Max(.22,minimum),Math.Min(Math.Min(.78,maximum),at));
      var one=work;var two=work;
      // Keep both real windows usable even with a wide minimum size. In edge
      // mode they overlap, showing just the outside strip of the lower one.
      int right=edge?start+(int)Math.Round(track*.9):middle;
      int left=edge?start+(int)Math.Round(track*.1):middle;
      if(across){one.r=right-gap;two.l=left+gap;}
      else{one.b=right-gap;two.t=left+gap;}
      settled=DateTime.UtcNow.AddMilliseconds(650);
      return Position(first,one,false)&&Position(second,two,false);
    }
    public void FlipEdge(){
      // The two panes already have the correct physical sizes. Flip stacking
      // without replaying a resize or changing the saved app order.
      ratio=ratio<.5?.9:.1;
      settled=DateTime.UtcNow.AddMilliseconds(450);
      ShowLarge();
    }
    public void ShowLarge(){
      if(!edge||!Current())return;
      if(GetForegroundWindow()!=large)SetForegroundWindow(large);
      if(Current())SetWindowPos(small,large,0,0,0,0,0x4213);
    }
    public string Message(string to){
      return "corner savepair "+to+" "+first.ToInt64()+"-"+a+" "+second.ToInt64()+"-"+b+" "+
        (across?"x":"y")+" "+(int)Math.Round(1000*ratio);
    }
    void ReverseSlots(){
      var tmp=first;first=second;second=tmp;
      int id=a;a=b;b=id;
      double prior=minimum;minimum=1-maximum;maximum=1-prior;
    }
    public bool Swap(){
      if(!Current())return false;
      double prior=ratio;
      ReverseSlots();
      if(Place(prior))return true;
      ReverseSlots();Place(prior);return false;
    }
    public void Reflow(){minimum=0;maximum=1;Place(ratio);}
    public void Expand(bool keepFirst){
      if(!Current())return;
      IntPtr top=keepFirst?first:second;
      IntPtr other=keepFirst?second:first;
      if(Position(top,work,true)){
        ForgetPair(first);
        // Restore the other pane to a normal full launch the next time it is selected.
        floating.Remove(other);
        if(GetForegroundWindow()==other)SetForegroundWindow(top);
        SetWindowPos(top,IntPtr.Zero,0,0,0,0,0x4013);
      }
    }
    public bool Frame(out Rect r,IntPtr w){
      if(DwmGetWindowAttribute(w,9,out r,16)!=0&&!GetWindowRect(w,out r))return false;
      return true;
    }
    // Reconcile minimum window sizes reported by DWM after asynchronous resizing.
    public bool Check(){
      if(DateTime.UtcNow<settled)return true;
      Rect one,two;
      if(!Frame(out one,first)||!Frame(out two,second))return false;
      int lo=across?one.r:one.b,hi=across?two.l:two.t;
      var limit=(int)Math.Max(3,3*scale);
      if(Math.Abs((across?one.l:one.t)-start)>limit)return false;
      if(across?(Math.Abs(one.t-work.t)>limit||Math.Abs(two.t-work.t)>limit):
          (Math.Abs(one.l-work.l)>limit||Math.Abs(two.l-work.l)>limit))return false;
      int end=across?two.r:two.b;
      if(edge){
        int right=start+(int)Math.Round(track*.9),left=start+(int)Math.Round(track*.1);
        return Math.Abs(lo-right+gap)<=limit&&Math.Abs(hi-left-gap)<=limit&&Math.Abs(end-start-track)<=limit;
      }
      if(Math.Abs(lo-middle+gap)<=limit&&Math.Abs(hi-middle-gap)<=limit&&Math.Abs(end-start-track)<=limit)return true;
      // Some apps enforce their minimum size by moving the leading edge
      // while keeping the far edge anchored. Account for both forms of
      // clamping before rejecting the group.
      double adjusted;
      if(FitSplit(ratio,start,track,gap,lo,hi,end,limit,ref minimum,ref maximum,out adjusted))
        return Place(adjusted);
      return false;
    }
  }
  // Called on the existing edge UI thread. No timer or input hook per window.
  internal static void SyncSplit(){
    if(!System.Threading.Monitor.TryEnter(modeGate))return;
    try{
      SyncTrio();
      if(links.Count==0){if(handle!=null&&handle.OnScreen)handle.Release();return;}
      var fg=GetForegroundWindow();
      Pair p;
      if(!links.TryGetValue(fg,out p)||!p.Current()){
        if(handle!=null&&handle.OnScreen)handle.Release();
        if(p!=null&&IsZoomed(fg))ForgetPair(fg);
        if(links.Count>0)foreach(var item in new HashSet<Pair>(links.Values))if(!item.Alive())EndMissingPair(item);
        return;
      }
      var display=MonitorFromWindow(fg,2);
      var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
      if(!GetMonitorInfo(display,ref m))return;
      var work=SplitArea(display,m);
      if(!work.Equals(p.work)){
        if(handle!=null)handle.Release();
        if((p.work.r-p.work.l>=p.work.b-p.work.t)!=(work.r-work.l>=work.b-work.t))p.across=!p.across;
        p.work=work;p.UpdateScale();p.Reflow();
      }
      if(handle==null)handle=new Divider();
      if(!handle.Dragging&&!p.Check()){
        ForgetPair(fg);handle.Release();return;
      }
      if(!handle.Dragging&&p.edge&&fg==p.small&&DateTime.UtcNow>=p.settled){
        // Selecting the smaller app from the taskbar also gives it the larger area.
        p.FlipEdge();
        handle.Release();
      }
      handle.Attach(p,fg);
    }finally{
      try{SyncPaneHeaders();}finally{System.Threading.Monitor.Exit(modeGate);}
    }
  }

  static readonly string[] SplitTargets={"home","dock","edge"};
  static int SplitButton(Point local,Rectangle rect,bool choose){
    if(!rect.Contains(local))return 0;
    return (choose?4:1)+3*(local.X-rect.Left)/rect.Width;
  }
  static void DrawSplitTools(Graphics g,Rectangle tools,float scale,bool across,bool light,bool choose){
      Func<int,int> U=n=>(int)Math.Round(n*scale);
      var ink=light?Brushes.Black:Brushes.White;
      if(choose){
        var names=new[]{"Главный экран","Избранное","Панель Edge"};
        using(var font=new Font("Segoe UI",Math.Min(U(14),tools.Width/26f),FontStyle.Regular,GraphicsUnit.Pixel))
        using(var center=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center,FormatFlags=StringFormatFlags.NoWrap})
        using(var stroke=new Pen(Color.FromArgb(75,light?Color.Black:Color.White),U(1))){
          var part=tools;part.Width/=3;
          for(int i=0;i<3;i++){
            part.X=tools.X+i*part.Width;
            g.DrawString(names[i],font,ink,part,center);
            if(i!=0)g.DrawLine(stroke,part.Left,part.Top+U(13),part.Left,part.Bottom-U(13));
          }
        }
        return;
      }
      using(var pen=new Pen(ink,2)){
        pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
        g.TranslateTransform(tools.Left+U(30),tools.Top+U(27));g.ScaleTransform(scale,scale);
        if(!across)g.RotateTransform(90);
        g.DrawLines(pen,new[]{new Point(-11,-5),new Point(10,-5),new Point(5,-10)});
        g.DrawLines(pen,new[]{new Point(11,5),new Point(-10,5),new Point(-5,10)});
        g.ResetTransform();g.TranslateTransform(tools.Left+tools.Width/2,tools.Top+U(27));g.ScaleTransform(scale,scale);
        g.DrawArc(pen,-10,-10,20,20,-123,269);
        g.DrawLines(pen,new[]{new Point(-9,-3),new Point(-6,-10),new Point(1,-8)});
        g.ResetTransform();g.TranslateTransform(tools.Right-U(30),tools.Top+U(27));g.ScaleTransform(scale,scale);
        var star=new PointF[10];
        for(int i=0;i<10;i++){
          double angle=Math.PI*(i*.2-.5),radius=i%2==0?12:6.1;
          star[i]=new PointF((float)(Math.Cos(angle)*radius),(float)(Math.Sin(angle)*radius));
        }
        g.DrawPolygon(pen,star);
      }
    }

  sealed class Divider:Form {
    Pair pair;
    int pointer=-1,origin,button;
    bool moving,menu,choose,light;
    double previous;
    DeskHint preview;
    int? guide;
    public Rectangle PreviewBounds{get{return preview!=null&&preview.OnScreen?preview.Bounds:Rectangle.Empty;}}
    protected override void Dispose(bool disposing){
      if(disposing&&preview!=null){preview.Dispose();preview=null;}
      base.Dispose(disposing);
    }
    void HidePreview(){
      guide=null;
      if(preview!=null)preview.Release();
    }
    // Use the same thresholds for feedback and release.
    static double Snap(double at){
      if(at<.035||at>.965)return at<.5?0:1;
      if(at<.17||at>.83)return at<.5?.1:.9;
      if(Math.Abs(at-.5)<.025)return .5;
      if(Math.Abs(at-1.0/3)<.025)return 1.0/3;
      if(Math.Abs(at-2.0/3)<.025)return 2.0/3;
      return at;
    }
    void Preview(double at){
      if(at>=.17&&at<=.83){
        bool clear=guide.HasValue;
        HidePreview();
        // Do not resize either native window repeatedly inside one snap zone.
        int old=pair.middle;
        if(pair.edge||old!=pair.start+(int)Math.Round(pair.track*at))pair.Place(at);
        if(clear||old!=pair.middle||!tools.IsEmpty)Align();
        else Invalidate();
        return;
      }
      int mark=pair.start+(int)Math.Round(pair.track*at);
      int center=Limit(mark,pair.start+U(12),pair.start+pair.track-U(12));
      var r=pair.work;
      if(at>0&&at<1){
        if(pair.across){
          if(at<.5)r.l=mark+pair.gap;else r.r=mark-pair.gap;
        }else{
          if(at<.5)r.t=mark+pair.gap;else r.b=mark-pair.gap;
        }
      }
      var zone=Box(r);
      if(preview==null)preview=new DeskHint();
      if(guide==center&&PreviewBounds==zone)return;
      guide=center;Align();
      preview.DrawTarget(zone,pair.scale,light);
      SetWindowPos(Handle,new IntPtr(-1),0,0,0,0,0x13);
    }
    DateTime expires,last;
    Rectangle grip,tools;
    int U(int n){return (int)Math.Round(n*pair.scale);}
    public bool OnScreen{get{return IsHandleCreated&&IsWindowVisible(Handle);}}
    public bool Dragging{get{return pointer!=-1;}}
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var p=base.CreateParams;p.ExStyle|=0x08000080;return p;}
    }
    public Divider(){
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;
      AutoScaleMode=AutoScaleMode.None;StartPosition=FormStartPosition.Manual;
      DoubleBuffered=true;BackColor=Color.FromArgb(37,39,46);
      AccessibleName="Разделитель окон";
    }
    public void Release(){
      HidePreview();
      if(edgePane!=null)edgePane.Release();
      pointer=-1;moving=menu=choose=false;if(IsHandleCreated&&Capture)Capture=false;pair=null;
      if(OnScreen)SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x97);
    }
    public void Attach(Pair p,IntPtr fg){
      if(light!=lightPopup){
        light=lightPopup;
        BackColor=light?Color.FromArgb(230,232,240):Color.FromArgb(37,39,46);
        Invalidate();
      }
      if(p!=pair||!OnScreen){
        Release();pair=p;
        // If another app covered the partner, put it immediately behind the active pane.
        var peer=fg==p.first?p.second:p.first;
        if((GetWindowLong(fg,-20)&8)==0&&(GetWindowLong(peer,-20)&8)==0)
          SetWindowPos(peer,fg,0,0,0,0,0x4213);
        Align();
        SetWindowPos(Handle,new IntPtr(-1),Left,Top,Width,Height,0x50);
      }else if(menu&&!Dragging&&DateTime.UtcNow>expires){menu=false;Align();}
    }
    static GraphicsPath Pill(Rectangle rect){
      var path=new GraphicsPath();
      int d=Math.Min(rect.Width,rect.Height);
      if(rect.Width>=rect.Height){
        path.AddArc(rect.Left,rect.Top,d,d,90,180);path.AddArc(rect.Right-d,rect.Top,d,d,-90,180);
      }else{
        path.AddArc(rect.Left,rect.Top,d,d,180,180);path.AddArc(rect.Left,rect.Bottom-d,d,d,0,180);
      }
      path.CloseFigure();return path;
    }
    public void UpdateEdge(){menu=choose=false;Align();}
    void Align(){
      if(pair.edge&&!moving){
        if(edgePane==null)edgePane=new EdgePane();
        edgePane.Attach(pair);
        if(OnScreen)SetWindowPos(Handle,new IntPtr(-1),0,0,0,0,0x13);
      }else if(edgePane!=null)edgePane.Release();
      var w=pair.work;
      int mark=guide??pair.middle;
      var center=new Point(pair.across?mark:(w.l+w.r)/2,pair.across?(w.t+w.b)/2:mark);
      int dx=U(menu?(choose?388:176):12),dy=U(menu?84:12);
      var bounds=pair.across?new Rectangle(center.X-dx,w.t,2*dx,w.b-w.t)
         :new Rectangle(w.l,center.Y-dy,w.r-w.l,2*dy);
      if(!menu&&Bounds.Size==bounds.Size&&OnScreen&&grip.Width==(pair.across?U(24):U(66))&&tools.IsEmpty){
        if(Location!=bounds.Location)Location=bounds.Location;
        Invalidate();return;
      }
      Bounds=bounds;
      int x=Width/2,y=Height/2;
      var shape=new Region(pair.across?new Rectangle(x-pair.gap,0,2*pair.gap,Height)
        :new Rectangle(0,y-pair.gap,Width,2*pair.gap));
      grip=pair.across?new Rectangle(x-U(12),y-U(33),U(24),U(66)):new Rectangle(x-U(33),y-U(12),U(66),U(24));
      using(var path=Pill(grip))shape.Union(path);
      tools=Rectangle.Empty;
      if(menu){
        int length=Math.Min(U(choose?384:172),w.r-w.l-U(6));
        tools=new Rectangle(x-length/2,y-U(pair.across?102:64),length,U(54));
        if(!pair.across)tools.Y=y-U(74);
        tools.X=Math.Max(w.l-Left+U(2),Math.Min(tools.X,w.r-Left-tools.Width-U(2)));
        if(tools.Y+Top<w.t+U(2))tools.Y=y+U(17);
        if(tools.Top<0)tools.Y=0;
        using(var path=Pill(tools))shape.Union(path);
      }
      Region=shape;Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
      if(pair==null)return;
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      int x=Width/2,y=Height/2;
      if(moving)g.Clear(Color.FromArgb(47,124,244));
      var ink=light&&!moving?Brushes.Black:Brushes.White;
      for(int i=-1;i<=1;i++)g.FillEllipse(ink,x-U(2)+(pair.across?0:U(i*9)),
        y-U(2)+(pair.across?U(i*9):0),U(4),U(4));
      if(!menu)return;
      using(var path=Pill(tools))using(var bg=new SolidBrush(light?Color.FromArgb(250,250,253):Color.FromArgb(48,51,60)))g.FillPath(bg,path);
      DrawSplitTools(g,tools,pair.scale,pair.across,light,choose);
    }
    int Axis(Point pt){return pair.across?pt.X:pt.Y;}
    int Tool(Point pt){
      return menu?SplitButton(PointToClient(pt),tools,choose):0;
    }
    public void Input(int id,int phase,Point pt){
      lock(modeGate){
        Pair active;
        if(pair==null||!links.TryGetValue(pair.first,out active)||active!=pair||!pair.Current()){Release();return;}
        if(phase==0){
          if(Dragging)return;
          pointer=id;origin=Axis(pt);previous=pair.ratio;button=Tool(pt);
          last=DateTime.MinValue;return;
        }
        if(id!=pointer)return;
        int d=Axis(pt)-origin;
        if(phase==3){
          pointer=-1;HidePreview();
          if(moving&&pair.ratio!=previous)pair.Place(previous);
          moving=menu=false;Align();return;
        }
        if(button==0&&Math.Abs(d)>U(6)){moving=true;menu=false;}
        double at=Snap(previous+d/(double)pair.track);
        if(phase==1){
          if(moving&&(DateTime.UtcNow-last).TotalMilliseconds>=16){
            last=DateTime.UtcNow;
            // Commit the overlapping windows only on release, when focus can
            // change safely. Otherwise the wrong pane can obscure the preview.
            Preview(at);
          }
          return;
        }
        pointer=-1;
        if(moving){
          moving=false;HidePreview();
          if(at==0||at==1){pair.Expand(at==1);Release();return;}
          if(at!=pair.ratio)pair.Place(at);
        }else if(button!=0){
          if(Tool(pt)==button){
            if(button==1)pair.Swap();
            else if(button==2){pair.across=!pair.across;pair.Reflow();}
            else if(button==3){
              choose=true;expires=DateTime.UtcNow.AddSeconds(8);Align();return;
            }else if(button>=4&&button<=6){
              try{Console.WriteLine(pair.Message(SplitTargets[button-4]));}catch(System.IO.IOException){}
            }
          }
          menu=false;
        }else{
          choose=false;menu=!menu;expires=DateTime.UtcNow.AddSeconds(5);
        }
        if(pair.edge)pair.ShowLarge();
        Align();
      }
    }
    protected override void WndProc(ref Message m){
      if(m.Msg==0x24b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
      if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
        int id=(int)(m.WParam.ToInt64()&65535);uint type;
        if(m.Msg==0x246&&(!GetPointerType((uint)id,out type)||(type!=2&&type!=3))){base.WndProc(ref m);return;}
        long loc=m.LParam.ToInt64();
        int phase=m.Msg==0x24c||(m.WParam.ToInt64()&0x80000000L)!=0?3:m.Msg==0x246?0:m.Msg==0x247?2:1;
        Input(id,phase,new Point((short)loc,(short)(loc>>16)));m.Result=IntPtr.Zero;return;
      }
      base.WndProc(ref m);
    }
    protected override void OnMouseDown(MouseEventArgs e){
      if(e.Button==MouseButtons.Left&&!Dragging){Capture=true;Input(0,0,PointToScreen(e.Location));}
    }
    protected override void OnMouseMove(MouseEventArgs e){if(pointer==0)Input(0,1,PointToScreen(e.Location));}
    protected override void OnMouseUp(MouseEventArgs e){if(pointer==0){Input(0,2,PointToScreen(e.Location));Capture=false;}}
    protected override void OnMouseCaptureChanged(EventArgs e){if(pointer==0&&!Capture)Input(0,3,Point.Empty);}
  }
}
