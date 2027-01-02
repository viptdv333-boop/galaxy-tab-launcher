using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.IO;
sealed partial class AppContact {
  [DllImport("hid")] static extern int HidP_InitializeReportForID(int type,byte id,byte[] d,[Out]byte[] report,uint length);
  [DllImport("hid")] static extern int HidP_SetData(int type,Data[] arr,ref uint count,byte[] d,[In,Out]byte[] report,uint length);
  static void Require(bool condition,string message){
    if(!condition)throw new Exception(message);
  }
  static void Feed(AppContact sink,ScreenSource panel,int contacts,int delta){
    var p=panel.Contacts[0];
    var buffer=panel.Packet;
    Require(HidP_InitializeReportForID(0,(byte)p.Report,panel.Descriptor,buffer,(uint)buffer.Length)==0x110000,"init");
    for(int i=0;i<contacts;i++){
      p=panel.Contacts[i];
      var data=new Data[]{
        new Data{Index=(ushort)p.Tip,Value=1},
        new Data{Index=(ushort)p.X,Value=(uint)(p.X0+(p.X1-p.X0)*(50+delta+i*5)/100)},
        new Data{Index=(ushort)p.Y,Value=(uint)(p.Y0+(p.Y1-p.Y0)/2)}
      };
      uint n=3;
      Require(HidP_SetData(0,data,ref n,panel.Descriptor,buffer,(uint)buffer.Length)==0x110000,"set");
    }
    Require(panel.Decode(),"decode");sink.Emit(panel);
  }
  [STAThread] static int Main(){
    SetProcessDpiAwarenessContext(new IntPtr(-4));
    var pair=new DoubleTap();var a=new IntPtr(1);var b2=new IntPtr(2);
    Require(!pair.Complete(a,Point.Empty,10,25),"single");
    Require(!pair.Complete(a,new Point(55,15),30,25),"too far");
    Require(!pair.Complete(b2,new Point(55,15),60,25),"another app");
    Require(!pair.Complete(b2,new Point(56,16),60+System.Windows.Forms.SystemInformation.DoubleClickTime+1,25),"too late");
    pair.Reset();
    Require(!pair.Complete(a,Point.Empty,int.MaxValue-5,25),"first");
    Require(pair.Complete(a,new Point(4,5),int.MinValue+2,25),"double");
    Require(!pair.Complete(a,Point.Empty,int.MinValue+4,25),"third");
    var sink=new AppContact(-1);
    Require(sink.Start()&&sink.screens.Count>0,"missing hardware");
    foreach(var panel in sink.screens.Values){
      var original=Console.Out;
      var output=new StringWriter();
      Console.SetOut(output);
      try{
        Feed(sink,panel,1,0);Feed(sink,panel,1,10);Feed(sink,panel,1,0);Feed(sink,panel,0,0);
        Feed(sink,panel,1,0);Feed(sink,panel,2,0);Feed(sink,panel,0,0);
        Feed(sink,panel,1,0);System.Threading.Thread.Sleep(590);Feed(sink,panel,0,0);
        Require(output.ToString()=="","false gesture");
        Feed(sink,panel,1,0);Feed(sink,panel,1,0);Feed(sink,panel,0,0);Feed(sink,panel,0,0);
        Require(output.ToString()=="","single tap must stay hidden");
        Feed(sink,panel,1,0);Feed(sink,panel,0,0);
        Feed(sink,panel,1,0);Feed(sink,panel,0,0);
        var b=panel.Bounds;
        Require(output.ToString()=="corner dock "+(b.Left+b.Width/2)+" "+(b.Top+b.Height/2)+Environment.NewLine,"expected one reveal: "+output.ToString());
      }finally{Console.SetOut(original);}
    }
    Console.WriteLine("OK actual screen descriptor and active window: double tap, no single or repeat, ignore swipe, long press and pinch");
    return 0;
  }
}