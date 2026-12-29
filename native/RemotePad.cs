using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;

// Positions are physical pixels on the controlled display, even when it lies
// to the left of the tablet. Keep the gesture logic independent of SendInput.
sealed class PadMotion {
  readonly Dictionary<int,Point> contacts=new Dictionary<int,Point>();
  readonly Action<string,Point,int> output;
  readonly Rectangle target;
  readonly double scale,gain;
  double x,y,scroll;
  int started,firstLift;
  bool chord,slid,drag,blocked;
  public PadMotion(Rectangle bounds,double dpi,Point cursor,Action<string,Point,int> send) {
    target=bounds;scale=dpi;output=send;
    gain=Math.Max(1,Math.Max(bounds.Width,bounds.Height)/850.0)/dpi;
    x=bounds.Contains(cursor)?cursor.X:bounds.Left+bounds.Width/2;
    y=bounds.Contains(cursor)?cursor.Y:bounds.Top+bounds.Height/2;
  }
  public Point Cursor {get{return new Point((int)Math.Round(x),(int)Math.Round(y));}}
  public bool Busy {get{return contacts.Count!=0;}}
  void EndDrag(){if(drag){drag=false;output("up",Cursor,0);}}
  public void Cancel(){blocked=true;contacts.Clear();EndDrag();}
  public void Down(int id,Point p,int now){
    if(contacts.Count==0){
      blocked=chord=slid=false;scroll=0;started=now;
    }else{
      if(chord||contacts.Count!=1||drag||slid||unchecked((uint)(now-started))>260)blocked=true;
      chord=true;EndDrag();
    }
    contacts[id]=p;
  }
  public void Hold(int now){
    if(!blocked&&!chord&&!slid&&!drag&&contacts.Count==1&&unchecked((uint)(now-started))>=450){
      drag=true;output("down",Cursor,0);
    }
  }
  public void Move(int id,Point p,int now){
    Point old;
    if(blocked||!contacts.TryGetValue(id,out old))return;
    Hold(now);
    int dx=p.X-old.X,dy=p.Y-old.Y;
    if(dx==0&&dy==0)return;
    if(!slid&&!drag&&dx*dx+dy*dy<36*scale*scale)return;
    contacts[id]=p;slid=true;
    if(chord){
      // A short flick can arrive entirely in the two UP packets. Include
      // the second finger's final delta, then ignore any trailing movement.
      if(contacts.Count!=2&&unchecked((uint)(now-firstLift))>85)return;
      scroll-=dy/(2*scale);
      int steps=(int)(scroll/30);
      if(steps!=0){scroll-=steps*30;output("wheel",Cursor,Math.Max(-6,Math.Min(6,steps))*120);}
    }else{
      x=Math.Max(target.Left,Math.Min(target.Right-1,x+dx*gain));
      y=Math.Max(target.Top,Math.Min(target.Bottom-1,y+dy*gain));
      output("move",Cursor,0);
    }
  }
  public void Up(int id,Point p,int now){
    if(!contacts.ContainsKey(id))return;
    Move(id,p,now);
    if(chord&&contacts.Count==2)firstLift=now;
    contacts.Remove(id);
    if(contacts.Count!=0)return;
    if(drag)EndDrag();
    else if(!blocked&&!slid&&unchecked((uint)(now-started))<450)output(chord?"right":"left",Cursor,0);
  }
}

sealed class RemotePad : Form {
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
  [DllImport("user32.dll")] static extern bool GetPointerType(uint id,out uint kind);
  [DllImport("user32.dll")] static extern uint SendInput(uint n,Input[] data,int size);
  [StructLayout(LayoutKind.Sequential)] internal struct MousePacket {
    public int dx,dy,data; public uint flags,time; public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Sequential)] internal struct Input {public uint type;public MousePacket mouse;}
  readonly Func<uint,Input[],int,uint> send;
  uint release;
  readonly IntPtr dock;
  readonly int owner;
  readonly Rectangle source;
  readonly Screen[] targets;
  readonly Timer timer=new Timer();
  readonly double scale;
  int index,buttonId=-1,button;
  Rectangle exitBox,displayBox;
  PadMotion motion;
  bool failed;
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams {get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}}
  static bool Owned(IntPtr h,int expected){
    int pid;return GetWindowThreadProcessId(h,out pid)!=0&&pid==expected;
  }
  bool Connected(){
    return Owned(dock,owner)&&Screen.FromHandle(dock).Bounds==source&&
      Array.Exists(Screen.AllScreens,s=>s.DeviceName==targets[index].DeviceName&&s.Bounds==targets[index].Bounds);
  }
  public static int Normalize(int pos,int offset,int length){
    return Math.Min(65535,Math.Max(0,(int)((pos-offset+.5)*65536/length)));
  }
  void Emit(string action,Point at,int data){
    if(action!="up"&&(failed||!Connected())){if(!failed)Close();return;}
    if(action=="up"&&release==0)return;
    bool swap=SystemInformation.MouseButtonsSwapped;
    uint press=(action=="right")!=swap?8u:2u;
    var area=SystemInformation.VirtualScreen;
    var packets=new List<Input>();
    if(action!="up")packets.Add(new Input{mouse=new MousePacket{flags=0xc001,
      dx=Normalize(at.X,area.Left,area.Width),dy=Normalize(at.Y,area.Top,area.Height)}});
    if(action=="wheel")packets.Add(new Input{mouse=new MousePacket{flags=0x800,data=data}});
    if(action=="down"||action=="left"||action=="right")packets.Add(new Input{mouse=new MousePacket{flags=press}});
    if(action=="up"||action=="left"||action=="right")packets.Add(new Input{mouse=new MousePacket{flags=action=="up"?release:press*2}});
    int count=packets.Count;
    uint sent=send((uint)count,packets.ToArray(),Marshal.SizeOf(typeof(Input)));
    if(sent==count){
      if(action=="down")release=press*2;
      else if(action=="up")release=0;
    }
    if(sent!=count){
      if(sent==2&&count==3)release=press*2;
      if(action!="up"&&release!=0)Emit("up",at,0);
      failed=true;Invalidate();
    }
  }
  int Px(int n){return (int)Math.Round(n*scale);}
  void SelectScreen(int i){
    if(motion!=null)motion.Cancel();
    index=i;failed=false;
    motion=new PadMotion(targets[i].Bounds,scale,Cursor.Position,Emit);
    if(Visible)Emit("move",motion.Cursor,0);
    Invalidate();
  }
  internal RemotePad(IntPtr handle,int pid,Rectangle b,Screen[] screens,Func<uint,Input[],int,uint> sender){
    send=sender;
    dock=handle;owner=pid;source=b;targets=screens;
    scale=Math.Max(1,GetDpiForWindow(handle)/96.0);
    FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;DoubleBuffered=true;
    StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
    BackColor=Color.FromArgb(12,13,16);Text="DeX · Сенсорная панель";
    Bounds=b;
    exitBox=new Rectangle(b.Width-Px(84),Px(23),Px(58),Px(58));
    displayBox=new Rectangle(Px(24),Px(23),Math.Min(b.Width-Px(128),Px(260)),Px(58));
    SelectScreen(0);
    Shown+=delegate{Emit("move",motion.Cursor,0);};
    timer.Interval=60;
    timer.Tick+=delegate{
      if(!Connected()){Close();return;}
      motion.Hold(Environment.TickCount);
    };
    timer.Start();
  }
  protected override void OnFormClosing(FormClosingEventArgs e){
    timer.Stop();motion.Cancel();
    if(release!=0)Emit("up",motion.Cursor,0);
    base.OnFormClosing(e);
  }
  protected override void Dispose(bool disposing){
    if(disposing){timer.Dispose();if(motion!=null)motion.Cancel();}
    base.Dispose(disposing);
  }
  int ButtonAt(Point p){return exitBox.Contains(p)?1:displayBox.Contains(p)&&targets.Length>1?2:0;}
  void RunButton(int n){if(n==1)Close();else if(n==2)SelectScreen((index+1)%targets.Length);}
  protected override void OnMouseClick(MouseEventArgs e){if(!motion.Busy)RunButton(ButtonAt(e.Location));}
  protected override void WndProc(ref Message m){
    if(m.Msg==0x21||m.Msg==0x24b){m.Result=(IntPtr)3;return;}
    if(motion!=null&&(m.Msg==0x1f||m.Msg==0x24c)){
      motion.Cancel();buttonId=-1;
    }
    if(motion!=null&&(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247)){
      long data=m.WParam.ToInt64();int id=(int)(data&65535);uint kind;
      if(GetPointerType((uint)id,out kind)&&(kind==2||kind==3)){
        var p=PointToClient(new Point(unchecked((int)m.LParam.ToInt64())));
        int now=Environment.TickCount;
        if((data&0x80000000L)!=0){motion.Cancel();buttonId=-1;return;}
        if(m.Msg==0x246){
          if(buttonId!=-1){button=0;return;}
          button=motion.Busy?0:ButtonAt(p);
          if(button!=0)buttonId=id;else motion.Down(id,p,now);
        }else if(buttonId==id){
          if(m.Msg==0x247){buttonId=-1;if(ButtonAt(p)==button)RunButton(button);}
        }else if(m.Msg==0x245)motion.Move(id,p,now);
        else motion.Up(id,p,now);
        return;
      }
    }
    base.WndProc(ref m);
  }
  protected override void OnPaint(PaintEventArgs e){
    var g=e.Graphics;g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
    using(var bright=new Pen(Color.White,Px(2)))
    using(var muted=new SolidBrush(Color.FromArgb(167,171,183)))
    using(var fill=new SolidBrush(Color.FromArgb(36,37,43)))
    using(var label=new Font("Segoe UI",Px(16),FontStyle.Regular,GraphicsUnit.Pixel))
    using(var title=new Font("Segoe UI",Px(25),FontStyle.Bold,GraphicsUnit.Pixel))
    using(var center=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
      var circle=Rectangle.Inflate(exitBox,-Px(6),-Px(6));g.FillEllipse(fill,circle);
      int x=circle.Left+circle.Width/2,y=circle.Top+circle.Height/2,r=Px(8);
      g.DrawLine(bright,x-r,y-r,x+r,y+r);g.DrawLine(bright,x-r,y+r,x+r,y-r);
      g.DrawString("Дисплей "+targets[index].DeviceName.Replace(@"\\.\DISPLAY","")+(targets.Length>1?"   ›":""),
        label,Brushes.White,displayBox,center);
      int w=ClientSize.Width,h=ClientSize.Height;
      g.DrawString("Сенсорная панель",title,Brushes.White,w/2,h/2-Px(48),center);
      g.DrawString(failed?"Windows не разрешила управление. Закройте панель и повторите попытку.":
         "Одно касание — щелчок\nУдержание и движение — перетаскивание\nДва пальца — прокрутка или контекстное меню",
         label,muted,new RectangleF(Px(12),h/2-Px(16),w-Px(24),Px(112)),center);
    }
  }
  [STAThread] public static int Main(string[] args){
    long raw;int pid;
    if(args.Length!=2||!long.TryParse(args[0],out raw)||!int.TryParse(args[1],out pid)||pid<=0)return 1;
    var dock=new IntPtr(raw);
    if(!Owned(dock,pid))return 2;
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    var b=Screen.FromHandle(dock).Bounds;
    var targets=Array.FindAll(Screen.AllScreens,s=>!s.Bounds.IntersectsWith(b));
    if(targets.Length==0)return 3;
    Application.EnableVisualStyles();
    using(var pad=new RemotePad(dock,pid,b,targets,SendInput)){
      pad.Shown+=delegate{
        var watch=new System.Threading.Thread(new System.Threading.ThreadStart(delegate{
          try{Console.ReadLine();pad.BeginInvoke(new Action(pad.Close));}catch{}
        }));watch.IsBackground=true;watch.Start();
      };
      Application.Run(pad);
    }
    return 0;
  }
}
