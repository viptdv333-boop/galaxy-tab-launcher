using System;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Collections.Generic;

// Share contacts with the visible Edge handle, including a stroke that
// starts with one finger inside that handle and another just outside.
sealed partial class SideEdge {
  internal static volatile bool SplitEnabled;
  internal static volatile int BackLevel;
  // A single touch can be withdrawn until release. The Edge handle has
  // priority, and a second finger irrevocably turns this into a split attempt.
  sealed class BackStroke {
    int finger=-1,started;
    Point down;
    internal int Progress;
    internal void Reset(){finger=-1;Progress=0;}
    internal bool Track(int id,int phase,Point pt,bool left,double scale,int now,int level,bool blocked){
      if(blocked||level<1||level>4){Reset();return false;}
      if(phase==0){
        Reset();down=pt;finger=id;started=now;return false;
      }
      if(finger!=id)return false;
      double dx=(left?1:-1)*(pt.X-down.X)/scale,dy=Math.Abs(pt.Y-down.Y)/scale;
      if(phase==3||unchecked(now-started)>1350||dx< -6||dy>Math.Max(16,dx*.88)){
        Reset();return false;
      }
      Progress=(int)Math.Round(Math.Min(1,Math.Max(0,(dx-6)/(50-level*6)))*100);
      if(phase!=2)return false;
      bool commit=Progress==100;Reset();return commit;
    }
  }
  sealed class BackHint:Form {
    readonly bool left;
    readonly double dpi;
    bool ready;
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x080000a0;return cp;}
    }
    internal BackHint(bool left,double dpi){
      this.left=left;this.dpi=dpi;
      FormBorderStyle=FormBorderStyle.None;AutoScaleMode=AutoScaleMode.None;
      StartPosition=FormStartPosition.Manual;ShowInTaskbar=false;TopMost=true;DoubleBuffered=true;
      int d=(int)Math.Round(38*dpi);
      Size=new Size(d,d);
      using(var path=new System.Drawing.Drawing2D.GraphicsPath()){
        path.AddEllipse(0,0,d,d);Region=new Region(path);
      }
      BackColor=Color.FromArgb(40,42,51);Opacity=.86;
    }
    internal void UpdateHint(Rectangle screen,int y,int progress){
      int x=(int)Math.Round((progress*.25-17)*dpi);
      Location=new Point(left?screen.Left+x:screen.Right-Width-x,y-Height/2);
      bool active=progress==100;
      if(ready!=active){ready=active;Invalidate();}
      if(!Visible)Show();
    }
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;
      g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
      g.Clear(ready?Color.FromArgb(44,110,225):BackColor);
      g.TranslateTransform(Width/2f,Height/2f);g.ScaleTransform((float)dpi,(float)dpi);
      using(var pen=new Pen(Color.White,2.4f)){
        pen.LineJoin=System.Drawing.Drawing2D.LineJoin.Round;
        pen.StartCap=pen.EndCap=System.Drawing.Drawing2D.LineCap.Round;
        int s=left?1:-1;
        g.DrawLines(pen,new[]{new Point(3*s,-7),new Point(-4*s,0),new Point(3*s,7)});
      }
    }
  }
  internal sealed class Swipe {
    sealed class Finger {
      internal Point start;
      internal int x,y;
      internal bool Inward(double scale){return x>=36*scale&&x>Math.Abs(y)*1.12;}
    }
    readonly Dictionary<int,Finger> contacts=new Dictionary<int,Finger>();
    Finger first,second;
    int since,liftedAt;
    bool chord,rejected,lifted;
    internal bool Active {get{return contacts.Count!=0;}}
    internal bool CanJoin(double dpi){
      return first!=null&&!chord&&!rejected&&(double)first.x*first.x+(double)first.y*first.y<576*dpi*dpi;
    }
    internal bool Bottom(int id,int phase,Point pt,double dpi,int now,out bool open){
      // Rotate into the same coordinate frame as a swipe from the left.
      return Track(id,phase,new Point(-pt.Y,pt.X),true,dpi,now,out open);
    }
    internal void Reset(){
      contacts.Clear();first=second=null;chord=rejected=lifted=false;
    }
    internal bool Track(int id,int phase,Point p,bool left,double dpi,int now,out bool open){
      open=false;
      int elapsed=unchecked(now-since);
      Finger f;
      if(phase==0){
        if(contacts.Count==0||elapsed>2800){
          Reset();since=now;
        }
        f=new Finger{start=p};contacts[id]=f;
        if(first==null)first=f;
        else{
          if(!CanJoin(dpi)||elapsed>280||Math.Abs(p.Y-first.start.Y)>=360*dpi)rejected=true;
          chord=true;
          second=f;
        }
        return chord;
      }
      if(!contacts.TryGetValue(id,out f))return false;
      f.x=(left?1:-1)*(p.X-f.start.X);f.y=p.Y-f.start.Y;
      bool handled=chord;
      if(phase==2||phase==3){
        // Keep the first completed stroke for one brief inter-finger delay.
        // A replacement finger, cancellation or early lift must never fire.
        if(phase!=2||!chord||rejected||elapsed>=1250||!f.Inward(dpi))rejected=true;
        else if(first.Inward(dpi)&&second.Inward(dpi)){
          open=(!lifted||unchecked((uint)(now-liftedAt))<=160)&&Math.Abs(first.y-second.y)<68*dpi;
          rejected=true;
        }else if(!lifted){lifted=true;liftedAt=now;}
        else rejected=true;
        contacts.Remove(id);
        if(contacts.Count==0)Reset();
      }
      return handled;
    }
  }
  sealed class SplitBand:Form {
    readonly SideEdge shelf;
    internal readonly bool left;
    readonly Swipe swipe=new Swipe();
    readonly BackStroke back=new BackStroke();
    BackHint hint;
    int level;
    void Cancel(){
      swipe.Reset();back.Reset();
      if(hint!=null&&hint.Visible)hint.Hide();
    }
    protected override void Dispose(bool disposing){
      if(disposing&&hint!=null){hint.Dispose();hint=null;}
      base.Dispose(disposing);
    }
    Rectangle cut;
    IntPtr source;
    int sourcePid;
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}
    }
    internal SplitBand(SideEdge parent,bool left){
      shelf=parent;this.left=left;
      FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;
      StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
      BackColor=Color.Black;Opacity=.009;
      var b=parent.screen;double dpi=parent.scale;
      int w=(int)Math.Ceiling(5*dpi),pad=(int)Math.Ceiling(60*dpi);
      Bounds=new Rectangle(left?b.Left:b.Right-w,b.Top+pad,w,Math.Max(1,b.Height-2*pad));
    }
    [DllImport("user32.dll")]static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,int flags);
    internal void Align(IntPtr fg,int pid,Rectangle exclude){
      int next=BackLevel;
      if(source!=fg||sourcePid!=pid||cut!=exclude||level!=next){
        Cancel();source=fg;sourcePid=pid;cut=exclude;level=next;
        int width=(int)Math.Ceiling((level<2?5:3+2*level)*shelf.scale);
        Rectangle bounds=shelf.screen;
        if(Width!=width)Bounds=new Rectangle(left?bounds.Left:bounds.Right-width,Top,width,Height);
        var area=new Region(new Rectangle(0,0,Width,Height));
        if(!cut.IsEmpty){exclude.Offset(-Left,-Top);area.Exclude(exclude);}
        Region=area;
      }
      if(!Visible){Show();SetWindowPos(Handle,new IntPtr(-1),0,0,0,0,0x53);}
    }
    internal void Clear(){Cancel();source=IntPtr.Zero;if(Visible)Hide();}
    internal bool Feed(int id,int phase,Point p){
      if((!SplitEnabled&&BackLevel==0)||source==IntPtr.Zero)return false;
      bool pick;int now=Environment.TickCount;
      bool handled=swipe.Track(id,phase,p,left,shelf.scale,now,out pick);
      bool go=back.Track(id,phase,p,left,shelf.scale,now,level,handled||level!=BackLevel||
        (phase==0&&!cut.IsEmpty&&cut.Contains(p)));
      if(back.Progress>0){
        if(hint==null)hint=new BackHint(left,shelf.scale);
        hint.UpdateHint(shelf.screen,p.Y,back.Progress);
      }else if(hint!=null&&hint.Visible)hint.Hide();
      if(handled&&shelf.pointer>=0&&left==(shelf.options[1]==1)){
        shelf.CancelInput();
      }
      int pid;
      if(go&&BackLevel>0&&GetForegroundWindow()==source&&GetWindowThreadProcessId(source,out pid)!=0&&pid==sourcePid)
        Console.WriteLine("corner sideback "+source.ToInt64()+"-"+sourcePid);
      if(pick&&SplitEnabled&&GetForegroundWindow()==source&&GetWindowThreadProcessId(source,out pid)!=0&&pid==sourcePid){
        AllowSetForegroundWindow(shelf.owner);
        var display=shelf.screen;
        Console.WriteLine("corner sidesplit "+display.Left+" "+display.Top+" "+
          source.ToInt64()+"-"+sourcePid+(left?" left":" right"));
      }
      return handled;
    }
    [StructLayout(LayoutKind.Sequential)]struct Source{internal int device,origin;}
    [DllImport("user32.dll")]static extern bool GetCurrentInputMessageSource(out Source msg);
    protected override void WndProc(ref Message m){
      if(m.Msg==0x84){
        Source s;
        if(GetCurrentInputMessageSource(out s)&&(s.device==2||s.device==8||s.device==16)){
          m.Result=new IntPtr(-1);return;
        }
      }
      if(m.Msg==0x24b||m.Msg==0x21){m.Result=new IntPtr(3);return;}
      if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
        long w=m.WParam.ToInt64(),p=m.LParam.ToInt64();
        int id=(int)(w&65535);uint kind;
        if(m.Msg==0x246&&(!GetPointerType((uint)id,out kind)||kind!=2)){base.WndProc(ref m);return;}
        Feed(id,m.Msg==0x24c||(w&0x80000000L)!=0?3:m.Msg==0x246?0:m.Msg==0x245?1:2,new Point((short)p,(short)(p>>16)));
        m.Result=IntPtr.Zero;return;
      }
      base.WndProc(ref m);
    }
  }
  SplitBand[] bands;
  void AlignBands(IntPtr fg,int pid){
    if((!SplitEnabled&&BackLevel==0)||pid==owner||!TouchEdge.FullApp(fg,screen,scale)){
      if(bands!=null)foreach(var band in bands)band.Clear();
      return;
    }
    if(bands==null)bands=new[]{new SplitBand(this,true),new SplitBand(this,false)};
    foreach(var band in bands)band.Align(fg,pid,Visible&&band.left==(Left==screen.Left)?Bounds:Rectangle.Empty);
  }
  protected override void Dispose(bool disposing){
    if(disposing)hold.Dispose();
    if(disposing&&bands!=null){foreach(var b in bands)b.Dispose();bands=null;}
    base.Dispose(disposing);
  }
}
