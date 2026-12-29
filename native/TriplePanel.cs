using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

partial class TabletPanel {
  // The picker carries a snapshot of the original partner. Reject a late drop
  // if either window has changed in the meantime.
  static string SplitPartner(string key){
    lock(modeGate){
      Pair pair;IntPtr w;
      if(!Candidate(key,out w)||!links.TryGetValue(w,out pair)||!pair.Ready()||
        IsIconic(pair.first)||IsIconic(pair.second)||IsZoomed(pair.first)||IsZoomed(pair.second))return "null";
      IntPtr peer=w==pair.first?pair.second:pair.first;
      int pid;GetWindowThreadProcessId(peer,out pid);
      return "{\"id\":\""+peer.ToInt64()+"-"+pid+"\",\"axis\":\""+(pair.across?"x":"y")+"\"}";
    }
  }
  static readonly Dictionary<IntPtr,Trio> trios=new Dictionary<IntPtr,Trio>();
  static TrioDivider[] rails;
  static Trio visibleTrio;
  static void ForgetTrio(IntPtr h){
    Trio t;
    if(!trios.TryGetValue(h,out t))return;
    foreach(var w in t.windows)trios.Remove(w);
  }
  static void HideRails(){
    if(visibleTrio==null)return;
    foreach(var rail in rails)rail.Release();
    visibleTrio=null;
  }
  static bool Third(string[] parts,IntPtr h){
    IntPtr peer,add;Pair p;
    if(parts.Length!=6||!links.TryGetValue(h,out p)||!p.Ready()||!Candidate(parts[3],out peer)||
       peer!=(p.first==h?p.second:p.first)||!Candidate(parts[4],out add)||add==peer||add==h||
       !IsWindowEnabled(add)||links.ContainsKey(add)||trios.ContainsKey(add)||
       ((GetWindowLong(h,-20)|GetWindowLong(peer,-20)|GetWindowLong(add,-20))&8)!=0)return false;
    string side=parts[5];
    if(side!="left"&&side!="right"&&side!="top"&&side!="bottom")return false;
    var fg=GetForegroundWindow();
    if((fg!=h&&fg!=add)||IsIconic(h)||IsIconic(peer)||IsZoomed(h)||IsZoomed(peer))return false;
    var t=new Trio(p,add,side);
    var saved=new Placement{length=Marshal.SizeOf(typeof(Placement))};
    if(!GetWindowPlacement(add,ref saved))return false;
    int prior;bool had=floating.TryGetValue(add,out prior);
    // Check actual frames before committing.
    if(!t.Place()||!t.WaitFit()||
       (GetForegroundWindow()!=h&&GetForegroundWindow()!=add)){
      p.Place(p.ratio);
      if(t.Alive(add)){
        saved.flags|=4;SetWindowPlacement(add,ref saved);
        if(had)floating[add]=prior;else floating.Remove(add);
      }
      return false;
    }
    EndPopup(add);ForgetPair(h);
    foreach(var w in t.windows)trios[w]=t;
    return true;
  }
  static bool RestoreTrio(string[] args,IntPtr a){
    IntPtr b,c;int first,second;
    if(args.Length!=9||!Candidate(args[3],out b)||!Candidate(args[4],out c)||
       a==b||a==c||b==c||(args[5]!="x"&&args[5]!="y")||
       (args[6]!="row"&&args[6]!="first"&&args[6]!="last")||
       !int.TryParse(args[7],out first)||!int.TryParse(args[8],out second)||
       first<100||first>900||second<100||second>900||(args[6]=="row"&&second-first<100))return false;
    var display=MonitorFromWindow(dock==IntPtr.Zero?a:dock,2);
    var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
    if(!GetMonitorInfo(display,ref m))return false;
    var work=SplitArea(display,m);
    var t=new Trio(new[]{a,b,c},work,args[5]=="x",args[6],first,second);
    var before=new Placement[3];var prior=new int[3];
    for(int i=0;i<3;i++){
      var w=t.windows[i];
      before[i].length=Marshal.SizeOf(typeof(Placement));
      if(!IsWindowEnabled(w)||(GetWindowLong(w,-20)&8)!=0||!GetWindowPlacement(w,ref before[i]))return false;
      floating.TryGetValue(w,out prior[i]);
    }
    var origin=GetForegroundWindow();
    bool ok=t.Place()&&t.WaitFit();
    var now=GetForegroundWindow();
    if(!ok||(now!=origin&&Array.IndexOf(t.windows,now)<0)){
      // Keep applications open and restore their previous normal/minimized states.
      for(int i=0;i<3;i++){
        var w=t.windows[i];if(!t.Alive(w))continue;
        before[i].flags|=4;SetWindowPlacement(w,ref before[i]);
        if(prior[i]!=0)floating[w]=prior[i];else floating.Remove(w);
      }
      return false;
    }
    foreach(var w in t.windows){EndPopup(w);ForgetPair(w);}
    foreach(var w in t.windows)trios[w]=t;
    return true;
  }
  sealed class Trio {
    public IntPtr[] windows;
    readonly Dictionary<IntPtr,int> ids=new Dictionary<IntPtr,int>();
    public Rect work;
    public Rect[] box=new Rect[3];
    public Rectangle[] strips=new Rectangle[2];
    public double[] cuts=new double[2];
    public bool across,cross,trailing;
    public int gap;
    public double dpi;
    public DateTime settled;
    public int held=-1;
    public Trio(IntPtr[] members,Rect area,bool horizontal,string shape,int first,int second){
      windows=members;work=area;across=horizontal;cross=shape!="row";trailing=shape=="last";
      cuts[0]=first/1000.0;cuts[1]=second/1000.0;
      foreach(var w in windows){int id;GetWindowThreadProcessId(w,out id);ids[w]=id;}
      Scale(Math.Max(1,GetDpiForWindow(dock==IntPtr.Zero?windows[0]:dock)/96.0));
    }
    public RecentSplit RecentView(){
      return new RecentSplit(Array.ConvertAll(windows,w=>w.ToInt64()+"-"+ids[w]),across,cross?(trailing?"last":"first"):"row",cuts);
    }
    public bool Available(){return Array.TrueForAll(windows,w=>Alive(w)&&IsWindowEnabled(w)&&!IsZoomed(w));}
    public string Message(string target){
      var keys=Array.ConvertAll(windows,w=>w.ToInt64()+"-"+ids[w]);
      return "corner savepair "+target+" "+string.Join(" ",keys)+" "+(across?"x":"y")+
        " "+(cross?(trailing?"last":"first"):"row")+" "+(int)Math.Round(cuts[0]*1000)+" "+(int)Math.Round(cuts[1]*1000);
    }
    public Trio(Pair p,IntPtr add,string side){
      work=p.work;
      across=side=="left"||side=="right";
      cross=across!=p.across;
      trailing=cross&&(side=="bottom"||side=="right");
      windows=cross||side=="left"||side=="top"?new[]{add,p.first,p.second}:new[]{p.first,p.second,add};
      cuts[0]=cross?.5:1.0/3;
      cuts[1]=cross?(p.edge?.5:p.ratio):2.0/3;
      foreach(var w in windows){int id;GetWindowThreadProcessId(w,out id);ids[w]=id;}
      Scale(p.scale);
    }
    public void Scale(double value){dpi=value;gap=(int)Math.Round(value*4);Compute();}
    public bool Alive(IntPtr w){return Owned(w,ids[w])&&IsWindowVisible(w);}
    public bool Ready(){
      foreach(var w in windows)if(!Alive(w)||!IsWindowEnabled(w)||IsIconic(w)||IsZoomed(w))return false;
      return true;
    }
    public bool Along(int i){return i==0||!cross?across:!across;}
    public int Span(int i){return Along(i)?work.r-work.l:work.b-work.t;}
    // First cut splits off a whole pane. The other two can share either axis.
    void Divide(Rect area,int i,out Rect before,out Rect after){
      bool x=Along(i);
      int at=(x?work.l:work.t)+(int)Math.Round(Span(i)*cuts[i]);
      before=after=area;
      if(x){before.r=at-gap;after.l=at+gap;strips[i]=Rectangle.FromLTRB(at-gap,area.t,at+gap,area.b);}
      else{before.b=at-gap;after.t=at+gap;strips[i]=Rectangle.FromLTRB(area.l,at-gap,area.r,at+gap);}
    }
    public void Compute(){
      Rect rest;
      if(trailing)Divide(work,0,out rest,out box[0]);
      else Divide(work,0,out box[0],out rest);
      Divide(rest,1,out box[1],out box[2]);
    }
    public bool Place(){
      Compute();settled=DateTime.UtcNow.AddMilliseconds(470);
      for(int i=0;i<3;i++){
        var h=windows[i];
        if(!Alive(h)||!IsWindowEnabled(h)||!Position(h,box[i],false))return false;
      }
      return true;
    }
    public bool Fits(){
      int tolerance=(int)(dpi*3);
      for(int i=0;i<3;i++){
        Rect f;var b=box[i];var h=windows[i];
        if(DwmGetWindowAttribute(h,9,out f,16)!=0&&!GetWindowRect(h,out f))return false;
        if(Math.Abs(f.l-b.l)>tolerance||Math.Abs(f.t-b.t)>tolerance||
           Math.Abs(f.b-b.b)>tolerance||Math.Abs(f.r-b.r)>tolerance)return false;
      }
      return true;
    }
    // Win32 clamps each window independently. Allocate any observed minimum
    // first and share the remainder, leaving the separator gaps untouched.
    bool Adjust(){
      int[] width=new int[3],height=new int[3];
      for(int j=0;j<3;j++){
        Rect f;
        if(DwmGetWindowAttribute(windows[j],9,out f,16)!=0)return false;
        var b=box[j];
        width[j]=f.r-f.l>b.r-b.l+3*dpi?f.r-f.l:(int)(190*dpi);
        height[j]=f.b-f.t>b.b-b.t+3*dpi?f.b-f.t:(int)(115*dpi);
      }
      var a=across?width:height;var bdim=across?height:width;
      int size=Span(0);
      if(cross){
        int other=Span(1);
        if(a[0]+Math.Max(a[1],a[2])+2*gap>size||bdim[1]+bdim[2]+2*gap>other||bdim[0]>other)return false;
        int lead=Limit(size/2,a[0]+gap,size-Math.Max(a[1],a[2])-gap);
        cuts[0]=(trailing?size-lead:lead)/(double)size;
        cuts[1]=Limit((int)(cuts[1]*other),bdim[1]+gap,other-bdim[2]-gap)/(double)other;
      }else{
        int free=size-4*gap;
        if(a[0]+a[1]+a[2]>free)return false;
        var parts=new int[3];int left=3;
        for(int k=0;k<3;k++){
          int biggest=-1;
          for(int j=0;j<3;j++)if(parts[j]==0&&(biggest<0||a[biggest]<a[j]))biggest=j;
          if(a[biggest]<=free/left)break;
          parts[biggest]=a[biggest];free-=parts[biggest];left--;
        }
        for(int j=0;j<3;j++)if(parts[j]==0){parts[j]=free/left;free-=parts[j];left--;}
        cuts[0]=(parts[0]+gap)/(double)size;cuts[1]=1-(parts[2]+gap)/(double)size;
      }
      return Place();
    }
    public bool WaitFit(){
      for(int i=0;i<27;i++){
        if(i==10&&Ready()&&!Fits()&&!Adjust())return false;
        if(Ready()&&Fits())return true;
        System.Threading.Thread.Sleep(14);
      }
      return false;
    }
    double[] previous;
    bool priorAxis;
    IntPtr[] order;
    public void ResetSnapshot(){previous=null;order=null;}
    public void Snapshot(){
      priorAxis=across;previous=(double[])cuts.Clone();order=(IntPtr[])windows.Clone();
    }
    public bool RestoreLast(){
      if(previous==null)return false;
      across=priorAxis;windows=order;cuts=previous;order=null;previous=null;
      return Place();
    }
    public bool Swap(int from,int to){
      if(from<0||to<0||from>=windows.Length||to>=windows.Length||from==to||!Ready())return false;
      Snapshot();
      var w=windows[from];windows[from]=windows[to];windows[to]=w;
      if(Place())return true;
      RestoreLast();return false;
    }
    public void Stack(IntPtr fg){
      if(GetForegroundWindow()!=fg||!Ready())return;
      foreach(var w in windows)if(w!=fg&&(GetWindowLong(fg,-20)&8)==0&&(GetWindowLong(w,-20)&8)==0)
        SetWindowPos(w,fg,0,0,0,0,0x4213);
    }
    public void Reduce(int which,bool minimize,bool detached=false){
      var lost=windows[which];var a=windows[which==0?1:0];var b=windows[which==2?1:2];
      bool x=Along(which==0?1:0);
      if(trailing&&which!=0){var tmp=a;a=b;b=tmp;}
      ForgetTrio(lost);HideRails();
      if(!detached)floating.Remove(lost);
      if(Alive(a)&&Alive(b)&&!IsIconic(a)&&!IsIconic(b)&&StartPair(a,b,work,x?"x":"y",500)){
        if(minimize&&Alive(lost)&&!IsIconic(lost))ShowWindowAsync(lost,7);
        if(!detached&&GetForegroundWindow()==lost)SetForegroundWindow(a);
      }else{floating.Remove(a);floating.Remove(b);}
    }
  }
  static void SyncTrio(){
    if(trios.Count==0){HideRails();return;}
    var fg=GetForegroundWindow();Trio t;
    if(!trios.TryGetValue(fg,out t)){
      HideRails();
      foreach(var stale in new HashSet<Trio>(trios.Values))
        if(Array.TrueForAll(stale.windows,w=>!stale.Alive(w)))ForgetTrio(stale.windows[0]);
      return;
    }
    for(int i=0;i<3;i++){
      var w=t.windows[i];
      if(!t.Alive(w)||IsIconic(w)){t.Reduce(i,false);return;}
      if(IsZoomed(w)){ForgetTrio(w);HideRails();return;}
    }
    if(!t.Ready()){HideRails();return;}
    var display=MonitorFromWindow(fg,2);
    var m=new Monitor{size=Marshal.SizeOf(typeof(Monitor))};
    if(!GetMonitorInfo(display,ref m)){HideRails();return;}
    var work=SplitArea(display,m);
    if(!work.Equals(t.work)){
      HideRails();
      if((work.r-work.l>work.b-work.t)!=(t.work.r-t.work.l>t.work.b-t.work.t))t.across=!t.across;
      t.ResetSnapshot();t.work=work;t.Scale(Math.Max(1,GetDpiForWindow(fg)/96.0));t.Place();
    }
    if(t.held<0&&DateTime.UtcNow>=t.settled){
      if(t.Fits()){t.ResetSnapshot();t.settled=DateTime.UtcNow.AddMilliseconds(400);}
      else{
        HideRails();
        if(!t.RestoreLast()){ForgetTrio(fg);return;}
      }
    }
    if(t!=visibleTrio){
      HideRails();
      if(rails==null)rails=new[]{new TrioDivider(0),new TrioDivider(1)};
      t.Stack(fg);visibleTrio=t;
    }
    foreach(var rail in rails)rail.Bind(t);
  }
  sealed class TrioDivider:PopupControl {
    Trio group;
    readonly int index;
    double initialCut;
    DateTime last,expires;
    bool menu,choose;
    int pressed;
    Rectangle grip,tool;
    public TrioDivider(int number){index=number;AccessibleName="Разделитель окон "+(number+1);}
    public override void Release(){
      if(group!=null&&group.held==index)group.held=-1;
      group=null;menu=choose=false;base.Release();
    }
    public void Bind(Trio t){
      if(group==t&&light==lightPopup&&OnScreen&&(!menu||finger>=0||DateTime.UtcNow<expires))return;
      if(group!=t)Release();
      group=t;scale=t.dpi;light=lightPopup;menu=choose=false;Align();
    }
    void Align(){
      var t=group;var line=t.strips[index];bool x=t.Along(index);
      int cx=line.Left+line.Width/2,cy=line.Top+line.Height/2;
      grip=x?new Rectangle(cx-U(12),cy-U(32),U(24),U(64)):new Rectangle(cx-U(32),cy-U(12),U(64),U(24));
      var outer=Rectangle.Union(line,grip);
      if(menu){
        int length=Math.Min(U(choose?384:172),t.work.r-t.work.l-U(6));
        tool=new Rectangle(Limit(cx-length/2,t.work.l+U(3),t.work.r-length-U(3)),cy-U(x?102:74),length,U(54));
        if(tool.Top<t.work.t+U(3))tool.Y=cy+U(x?42:22);
        outer=Rectangle.Union(outer,tool);
      }
      BackColor=light?Color.FromArgb(230,232,240):Color.FromArgb(37,39,46);
      Locate(outer,false);
      line.Offset(-outer.Left,-outer.Top);grip.Offset(-outer.Left,-outer.Top);
      var shape=new Region(line);
      using(var path=RoundBox(grip,U(12)))shape.Union(path);
      if(menu){
        tool.Offset(-outer.Left,-outer.Top);
        using(var path=RoundBox(tool,U(27)))shape.Union(path);
        SetWindowPos(Handle,new IntPtr(-1),0,0,0,0,0x13);
      }
      Region=shape;Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
      if(group==null)return;
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      bool x=group.Along(index);
      bool drag=group.held==index&&moved;
      if(drag)g.Clear(Color.FromArgb(47,124,244));
      using(var ink=new SolidBrush(drag?Color.White:Ink)){
        for(int k=-1;k<=1;k++){
          int a=grip.Left+grip.Width/2-U(2),b=grip.Top+grip.Height/2-U(2);
          g.FillEllipse(ink,a+(x?0:U(k*9)),b+(x?U(k*9):0),U(4),U(4));
        }
        if(menu)using(var bg=new SolidBrush(Surface))using(var path=RoundBox(tool,U(27))){
          g.FillPath(bg,path);DrawSplitTools(g,tool,(float)scale,x,light,choose);
        }
      }
    }
    protected override void Gesture(int phase,Point pt){
      var t=group;Trio active;
      if(t==null||!trios.TryGetValue(GetForegroundWindow(),out active)||active!=t||!t.Ready()){Release();return;}
      if(phase==0){
        if(t.held!=-1){finger=-1;return;}
        foreach(var other in rails)if(other!=this&&other.menu){other.menu=false;other.Align();}
        pressed=menu?SplitButton(PointToClient(pt),tool,choose):0;
        t.held=index;initialCut=t.cuts[index];last=DateTime.MinValue;t.Snapshot();return;
      }
      if(t.held!=index)return;
      if(phase>=2)t.held=-1;
      bool x=t.Along(index);
      int delta=x?pt.X-start.X:pt.Y-start.Y;
      if(phase==3){
        if(t.cuts[index]!=initialCut)t.RestoreLast();
        menu=false;
      }else if(pressed!=0){
        if(phase!=2)return;
        if(!moved&&SplitButton(PointToClient(pt),tool,choose)==pressed){
          if(pressed==1){
            t.Swap(index,index+1);
          }else if(pressed==2){
            t.across=!t.across;
            if(!t.Place())t.RestoreLast();
          }else if(pressed==3){
            choose=true;expires=DateTime.UtcNow.AddSeconds(8);Align();return;
          }else{
            try{Console.WriteLine(t.Message(SplitTargets[pressed-4]));}catch(System.IO.IOException){}
          }
        }
        menu=choose=false;
      }else if(moved){
        if(phase==1&&(DateTime.UtcNow-last).TotalMilliseconds<16)return;
        last=DateTime.UtcNow;menu=false;
        var at=initialCut+delta/(double)t.Span(index);
        if(phase==2&&(at<.04||at>.96)){
          bool leading=at<.04;
          if(t.cross&&index==0&&leading==t.trailing){
            // The opposite side contains two applications. Don't dismiss both.
            t.RestoreLast();
          }else{
            int drop=t.trailing&&index==0?0:leading?index:index+1;
            t.Reduce(drop,true);return;
          }
        }else{
          double low=!t.cross&&index==1?t.cuts[0]+.19:.19;
          double high=!t.cross&&index==0?t.cuts[1]-.19:.81;
          if(phase==2)foreach(var snap in new[]{1.0/3,.5,2.0/3})if(Math.Abs(at-snap)<.022)at=snap;
          t.cuts[index]=Math.Max(low,Math.Min(high,at));
          if(!t.Place())t.RestoreLast();
        }
      }else if(phase==2){
        choose=false;menu=!menu;expires=DateTime.UtcNow.AddSeconds(5);
      }else return;
      foreach(var rail in rails)if(rail.group==t)rail.Align();
    }
  }
}
