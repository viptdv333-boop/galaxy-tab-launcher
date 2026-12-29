using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// Capture is scoped to a single opted-in recording.
sealed partial class RecordTouch : ScreenInput {
  Rectangle crop;
  protected override void WndProc(ref Message m){
    if(m.Msg==0x8001){Application.ExitThread();return;}
    base.WndProc(ref m);
  }
  protected override void Emit(ScreenSource panel){
    foreach(var p in panel.Contacts){
      if((p.Report!=0&&panel.Packet[0]!=p.Report)||panel.Values[p.Tip]==0)continue;
      Point pt=panel.Position(p);
      if(!crop.Contains(pt))continue;
      uint id=p.ID<0?(uint)p.Link:panel.Values[p.ID];
      Console.WriteLine("{0} {1} {2}",id,pt.X-crop.X,pt.Y-crop.Y);
    }
  }
  int Run(string[] args){
    if(args.Length==1&&args[0]=="--check"){
      foreach(var item in screens.Values){
        item.Check();
        int old=item.Orientation;
        var finger=item.Contacts[0];
        item.Values[finger.X]=(uint)finger.X0;item.Values[finger.Y]=(uint)finger.Y0;
        Rectangle b=item.Bounds;
        Point[] corners={new Point(b.Left,b.Top),new Point(b.Right-1,b.Top),new Point(b.Right-1,b.Bottom-1),new Point(b.Left,b.Bottom-1)};
        for(int r=1;r<=4;r++){
          item.Orientation=r;
          if(item.Position(finger)!=corners[r-1])return 5;
        }
        item.Orientation=old;
      }
      if(screens.Count==0||!Register())return 1;
      Console.WriteLine("OK all orientations, registration, panels "+screens.Count);return 0;
    }
    if(args.Length!=5||args[0]!="--video"||!Console.IsOutputRedirected||!Console.IsInputRedirected)return 2;
    int[] p=new int[4];
    for(int i=0;i<4;i++)if(!int.TryParse(args[i+1],out p[i])||p[i]<-131072||p[i]>131072)return 2;
    if(p[2]<=0||p[3]<=0)return 2;
    crop=new Rectangle(p[0],p[1],p[2],p[3]);
    foreach(IntPtr key in new List<IntPtr>(screens.Keys))if(!screens[key].Bounds.Contains(crop))screens.Remove(key);
    if(screens.Count==0||!Register())return 3;
    var h=Handle;
    var watch=new Thread(new ThreadStart(delegate{
      try{Console.ReadLine();}finally{PostMessage(h,0x8001,IntPtr.Zero,IntPtr.Zero);}
    }));
    watch.IsBackground=true;watch.Start();
    Console.WriteLine("ready");
    Application.Run();
    return 0;
  }
  [STAThread] static int Main(string[] args){
    try{
      SetProcessDpiAwarenessContext(new IntPtr(-4));
      var reader=new RecordTouch();reader.Find();
      return reader.Run(args);
    }catch{return 4;}
  }
}
