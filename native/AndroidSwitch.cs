using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

sealed class AndroidSwitch:Form{
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
  readonly string root=Directory.GetParent(Application.StartupPath).FullName;
  int radius;
  bool moving,pressed;
  Point from,origin;
  static GraphicsPath Round(Rectangle r,int d){
    var p=new GraphicsPath();
    p.AddArc(r.Left,r.Top,d,d,180,90);p.AddArc(r.Right-d,r.Top,d,d,270,90);
    p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.Left,r.Bottom-d,d,d,90,90);p.CloseFigure();
    return p;
  }
  static void Logo(Graphics g,Rectangle r){
    var state=g.Save();
    g.TranslateTransform(r.Left,r.Top);g.ScaleTransform(r.Width/100f,r.Height/100f);
    using(var p=new Pen(Color.White,5)){
      p.StartCap=p.EndCap=LineCap.Round;
      g.DrawLine(p,18,12,31,32);g.DrawLine(p,82,12,69,32);
    }
    g.FillPie(Brushes.White,3,24,94,102,180,180);
    using(var b=new SolidBrush(Color.FromArgb(0,125,83))){
      g.FillEllipse(b,25,48,10,10);g.FillEllipse(b,65,48,10,10);
    }
    g.Restore(state);
  }
  static void MakeIcon(){
    using(var bmp=new Bitmap(128,128))
    using(var g=Graphics.FromImage(bmp))
    using(var p=Round(new Rectangle(0,0,128,128),54))
    using(var brush=new SolidBrush(Color.FromArgb(0,146,98)))
    using(var stream=File.Create(Path.Combine(Application.StartupPath,"Android.ico")))
    {
      g.SmoothingMode=SmoothingMode.AntiAlias;g.FillPath(brush,p);Logo(g,new Rectangle(11,20,106,106));
      using(var actual=Icon.FromHandle(bmp.GetHicon()))actual.Save(stream);
    }
  }
  readonly bool panel;
  public bool Pressing{get{return pressed;}}
  protected override bool ShowWithoutActivation{get{return panel;}}
  protected override CreateParams CreateParams{
    get{var cp=base.CreateParams;if(panel)cp.ExStyle|=0x08000080;return cp;}
  }
  public void FitPanel(double scale){
    int r=(int)Math.Round(20*scale);
    if(r==radius)return;
    radius=r;
    Size=new Size(radius*7,radius*2);
    using(var shape=Round(ClientRectangle,radius*2))Region=new Region(shape);
    Font=new Font("Segoe UI",radius*.73f,FontStyle.Bold,GraphicsUnit.Pixel);
  }
  public AndroidSwitch(bool quick=false){
    panel=quick;
    Text="Android";ShowInTaskbar=!panel;Icon=new Icon(Path.Combine(Application.StartupPath,"Android.ico"));FormBorderStyle=FormBorderStyle.None;
    StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
    DoubleBuffered=true;TopMost=true;BackColor=Color.FromArgb(0,125,83);
    if(panel){FitPanel(1);return;}
    var area=Screen.PrimaryScreen.WorkingArea;
    Location=new Point(area.Left+20,area.Top+80);
    radius=(int)Math.Round(28*GetDpiForWindow(Handle)/96.0);
    MinimumSize=MaximumSize=Size=new Size(radius*7,radius*2);
    Location=new Point(area.Left+radius/2,area.Bottom-radius*4);
    Shown+=delegate{
      WindowState=FormWindowState.Normal;Size=new Size(radius*7,radius*2);
      Location=new Point(area.Left+radius/2,area.Bottom-radius*4);
    };
    MaximizeBox=false;MinimizeBox=false;
    Resize+=delegate{if(WindowState!=FormWindowState.Normal)WindowState=FormWindowState.Normal;};
    using(var shape=Round(ClientRectangle,Height))Region=new Region(shape);
    Font=new Font("Segoe UI",radius*.61f,FontStyle.Bold,GraphicsUnit.Pixel);
  }
  protected override void OnPaint(PaintEventArgs e){
    var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
    Logo(g,new Rectangle(radius/2,radius/2,radius*6/5,radius*6/5));
    using(var f=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
      g.DrawString("Android",Font,Brushes.White,new RectangleF(radius*17/10,0,panel?radius*48/10:radius*34/10,radius*2),f);
    }
    if(panel)return;
    using(var p=new Pen(Color.White,Math.Max(2,radius/14))){
      int x=radius*6,y=radius,d=radius/5;
      g.DrawLine(p,x-d,y-d,x+d,y+d);g.DrawLine(p,x+d,y-d,x-d,y+d);
    }
  }
  int touch=-1;
  protected override void WndProc(ref Message m){
    if(panel&&(m.Msg==0x24b||m.Msg==0x21)){m.Result=new IntPtr(3);return;}
    if(m.Msg==0x246||m.Msg==0x245||m.Msg==0x247||m.Msg==0x24c){
      int id=(int)(m.WParam.ToInt64()&65535);
      var n=m.LParam.ToInt64();
      Point p=PointToClient(new Point((short)n,(short)(n>>16)));
      var e=new MouseEventArgs(MouseButtons.Left,1,p.X,p.Y,0);
      if(m.Msg==0x246&&touch<0){touch=id;OnMouseDown(e);}
      else if(id==touch){
        if(m.Msg==0x24c||(m.WParam.ToInt64()&0x80000000L)!=0){pressed=false;touch=-1;Capture=false;}
        else if(m.Msg==0x245)OnMouseMove(e);
        else if(m.Msg==0x247){touch=-1;OnMouseUp(e);}
      }
      m.Result=IntPtr.Zero;return;
    }
    base.WndProc(ref m);
  }
  protected override void OnMouseDown(MouseEventArgs e){
    if(e.Button!=MouseButtons.Left)return;
    pressed=true;Capture=true;moving=false;from=PointToScreen(e.Location);origin=Location;
  }
  protected override void OnMouseMove(MouseEventArgs e){
    if(!pressed)return;
    var pt=PointToScreen(e.Location);int dx=pt.X-from.X,dy=pt.Y-from.Y;
    if(!moving&&Math.Abs(dx)+Math.Abs(dy)<radius/3)return;
    moving=true;if(panel)return;var r=Screen.FromPoint(pt).WorkingArea;
    Location=new Point(Math.Max(r.Left,Math.Min(r.Right-Width,origin.X+dx)),Math.Max(r.Top,Math.Min(r.Bottom-Height,origin.Y+dy)));
  }
  protected override void OnMouseUp(MouseEventArgs e){
    if(!pressed)return;
    pressed=false;Capture=false;if(moving||!ClientRectangle.Contains(e.Location))return;
    if(!panel&&e.X>=radius*53/10){Close();return;}
    try{
      Process.Start(new ProcessStartInfo(Path.Combine(root,@"node_modules\electron\dist\electron.exe"),"\""+root+"\" --android-shell"){WorkingDirectory=root,UseShellExecute=true});
      Close();
    }catch{MessageBox.Show("Не удалось открыть лаунчер");}
  }
  [STAThread] static void Main(string[] args){
    if(args.Length==1&&args[0]=="--icon"){MakeIcon();return;}
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    bool created;
    using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\GalaxyTabletReturn",out created)){
      if(!created)return;
      if(Array.IndexOf(args,"--quick")>=0){
        using(var context=new QuickReturn(signal,Array.IndexOf(args,"--trace")>=0))Application.Run(context);
        return;
      }
      using(var button=new AndroidSwitch()){
        var timer=new System.Windows.Forms.Timer{Interval=350};
        timer.Tick+=delegate{if(signal.WaitOne(0))button.Close();};
        timer.Start();Application.Run(button);
      }
    }
  }
}
