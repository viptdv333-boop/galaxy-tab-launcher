using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

partial class TabletPanel {
  // Use a normal minimize, never park a real application outside the monitor.
  // A shell exit, app switch or restore from Recents must keep the app reachable.
  static bool Park(Popup p,int side,int y,Size size){
    p.LoadIcon();
    if(!p.Current()||!ShowWindowAsync(p.hwnd,6))return false;
    p.order=++sequence;p.side=side;p.tabY=y;p.hiddenSize=size;
    p.parked=true;p.pending=DateTime.UtcNow.AddMilliseconds(700).Ticks;
    Console.WriteLine("corner bubble "+p.hwnd.ToInt64()+"-"+p.pid);
    return true;
  }
  static bool Unpark(Popup p){
    Popup live;
    if(p==null||!popups.TryGetValue(p.hwnd,out live)||p!=live||!p.parked||
      !p.Alive()||!IsIconic(p.hwnd)||!IsWindowEnabled(p.hwnd))return false;
    if(!ShowWindowAsync(p.hwnd,9))return false;
    SetForegroundWindow(p.hwnd);p.pending=0;
    return true;
  }
  static bool Tuck(Popup p,Point start,Point end,Rectangle box,Rectangle area,double dpi){
    int dx=end.X-start.X;
    if(Math.Abs(dx)<58*dpi||end.Y<area.Top+16*dpi||end.Y>=area.Bottom)return false;
    int side=dx<0?-1:1;
    int gap=side<0?end.X-area.Left:area.Right-end.X;
    if(gap>36*dpi||gap< -8*dpi)return false;
    return Park(p,side,end.Y,box.Size);
  }
  static void Recenter(Popup p){
    if(p.hiddenSize.IsEmpty||!p.Alive()||IsIconic(p.hwnd)||IsZoomed(p.hwnd))return;
    var area=Available(p.hwnd);
    int top=(int)Math.Round((p.desk?70:p.pinnedMenu?57:31)*Math.Max(1,GetDpiForWindow(p.hwnd)/96.0));
    int width=Math.Min(p.hiddenSize.Width,area.Width);
    int height=Math.Min(p.hiddenSize.Height,area.Height-top);
    if(width<=0||height<=0)return;
    int x=area.Left+(area.Width-width)/2,y=area.Top+Math.Max(top,(area.Height-height)/2);
    Position(p.hwnd,new Rect{l=x,t=y,r=x+width,b=y+height},false);
  }
  // Created, moved and disposed only by the touch thread, even when a layout
  // request from another thread removes a popup while a finger is down.
  static readonly Dictionary<Popup,ReturnTab> tabs=new Dictionary<Popup,ReturnTab>();
  static void ClearTabs(){
    if(tabs.Count==0)return;
    foreach(var tab in tabs.Values)tab.Dispose();
    tabs.Clear();
  }
  static Rectangle TabArea(Rectangle work,int side,int y,double dpi,List<Rectangle> used){
    for(int spacing=work.Height<420*dpi?2:6;spacing>=2;spacing-=2){
      var b=FreeSlot(work,side,y,dpi,used,(int)Math.Round(spacing*dpi));
      if(!b.IsEmpty)return b;
    }
    return Rectangle.Empty;
  }
  static Rectangle FreeSlot(Rectangle work,int side,int y,double dpi,List<Rectangle> used,int gap){
    int w=(int)Math.Round(46*dpi),h=(int)Math.Round(64*dpi);
    int top=work.Top+(int)(36*dpi),bottom=work.Bottom-h-(int)(8*dpi);
    if(top>bottom||work.Width<2*w)return Rectangle.Empty;
    int x=side<0?work.Left:work.Right-w;
    int target=Limit(y-h/2,top,bottom);
    int best=int.MaxValue;
    var result=Rectangle.Empty;
    // A nearest free position is either the desired one or beside an obstacle.
    for(int i=-1;i<used.Count*2;i++){
      int at=i<0?target:(i%2==0?used[i/2].Top-gap-h:used[i/2].Bottom+gap);
      if(at<top||at>bottom||Math.Abs(at-target)>=best)continue;
      var box=new Rectangle(x,at,w,h);
      var test=Rectangle.Inflate(box,0,gap);
      bool free=true;
      foreach(var obstacle in used)if(test.IntersectsWith(obstacle)){free=false;break;}
      if(free){best=Math.Abs(at-target);result=box;if(best==0)break;}
    }
    return result;
  }
  static void SyncTabs(List<Popup> parked){
    if(tabs.Count>0){
      foreach(var p in new List<Popup>(tabs.Keys)){
        if(p.side!=0&&parked.Contains(p))continue;
        tabs[p].Dispose();tabs.Remove(p);
      }
    }
    if(!parked.Exists(p=>p.side!=0))return;
    var used=new List<Rectangle>();
    SideEdge.Reserve(used);
    if(tray!=null&&tray.OnScreen)used.Add(tray.Bounds);
    foreach(var p in parked){
      if(p.side==0)continue;
      var area=Available(p.hwnd);
      double dpi=Math.Max(1,GetDpiForWindow(p.hwnd)/96.0);
      var b=TabArea(area,p.side,p.tabY,dpi,used);
      if(b.IsEmpty){
        // No space on this edge: keep the window in the minimized icon stack.
        p.side=0;continue;
      }
      ReturnTab tab;
      if(!tabs.TryGetValue(p,out tab))tabs[p]=tab=new ReturnTab();
      tab.Attach(p,b,area);used.Add(tab.Bounds);
    }
  }
  sealed class ReturnTab:PopupControl {
    int revision=-1,side;
    public ReturnTab(){AccessibleName="Вернуть всплывающее окно";}
    public void Attach(Popup p,Rectangle bounds,Rectangle area){
      if(finger!=-1)return;
      bool fresh=Prepare(p,area);
      if(fresh||side!=p.side||Size!=bounds.Size){
        side=p.side;Size=bounds.Size;
        using(var path=RoundBox(ClientRectangle,U(20))){
          var shape=new Region(path);
          shape.Union(new Rectangle(side<0?0:Width/2,0,(Width+1)/2,Height));
          Region=shape;
        }
        Invalidate();
      }
      if(revision!=iconVersion){revision=iconVersion;Invalidate();}
      Locate(bounds,false);
    }
    protected override void Gesture(int phase,Point pt){
      if(phase==0){initial=Bounds;return;}
      if(phase==3){Location=initial.Location;return;}
      if(item==null||item.side!=side||!item.parked)return;
      int inward=(start.X-pt.X)*side,dy=pt.Y-start.Y;
      bool pull=inward>=U(26)&&inward>Math.Abs(dy);
      if(moved&&!pull)Top=Limit(initial.Top+dy,work.Top+U(36),work.Bottom-Height-U(8));
      if(phase!=2)return;
      if(!moved&&Bounds.Contains(pt)||pull){
        if(Unpark(item))Conceal();
      }else if(moved)item.tabY=Top+Height/2;
    }
    protected override void OnPaint(PaintEventArgs e){
      if(!System.Threading.Monitor.TryEnter(modeGate))return;
      try{
        var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
        g.InterpolationMode=InterpolationMode.HighQualityBicubic;
        g.ScaleTransform((float)scale,(float)scale);
        if(item!=null&&item.icon!=null)g.DrawImage(item.icon,side<0?6:10,9,30,30);
        int x=side<0?21:25;
        using(var pen=new Pen(Accent,2.3f)){
          pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
          g.DrawLines(pen,new[]{new Point(x+side*3,45),new Point(x-side*2,50),new Point(x+side*3,55)});
        }
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
  }
}
