using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// Receive only the screen digitizer collection (0D:04), never a pointer grab.
abstract class ScreenInput : NativeWindow {
  const uint DeviceInfo=0x2000000b, Preparsed=0x20000005;
  const int Success=0x110000;
  [StructLayout(LayoutKind.Sequential)] struct RawDevice { public IntPtr Handle; public uint Type; }
  [StructLayout(LayoutKind.Sequential)] struct Registration { public ushort Page,Usage; public uint Flags; public IntPtr Target; }
  [StructLayout(LayoutKind.Sequential)] protected struct Data { public ushort Index,Reserved; public uint Value; }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L,T,R,B; }
  [DllImport("user32")] protected static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  [DllImport("user32")] static extern uint GetRawInputDeviceList([Out]RawDevice[] a,ref uint n,uint size);
  [DllImport("user32")] static extern uint GetRawInputDeviceInfoW(IntPtr device,uint what,[In,Out]byte[] data,ref uint n);
  [DllImport("user32")] static extern bool GetPointerDeviceRects(IntPtr device,out Rect digitizer,out Rect display);
  [DllImport("user32")] static extern bool GetPointerDevice(IntPtr device,[Out]byte[] data);
  [DllImport("user32")] static extern bool RegisterRawInputDevices(Registration[] devices,uint n,uint size);
  [DllImport("user32")] static extern uint GetRawInputData(IntPtr raw,uint what,[Out]byte[] buf,ref uint size,uint header);
  [DllImport("user32")] protected static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
  [DllImport("hid")] static extern int HidP_GetCaps(byte[] d,[Out]byte[] caps);
  [DllImport("hid")] static extern int HidP_GetValueCaps(int type,[Out]byte[] arr,ref ushort n,byte[] d);
  [DllImport("hid")] static extern int HidP_GetButtonCaps(int type,[Out]byte[] arr,ref ushort n,byte[] d);
  [DllImport("hid")] static extern int HidP_GetData(int type,[Out]Data[] arr,ref uint count,byte[] d,byte[] report,uint length);
  [DllImport("hid")] static extern int HidP_InitializeReportForID(int type,byte id,byte[] d,[Out]byte[] report,uint length);
  [DllImport("hid")] static extern int HidP_SetData(int type,Data[] arr,ref uint count,byte[] d,[In,Out]byte[] report,uint length);
  static ushort U(byte[] a,int i){return BitConverter.ToUInt16(a,i);}
  static int I(byte[] a,int i){return BitConverter.ToInt32(a,i);}
  protected sealed class Contact {
    public int X=-1,Y=-1,Tip=-1,ID=-1,X0,Y0,X1,Y1,Link,Report;
    public bool Valid{get{return X>=0&&Y>=0&&Tip>=0&&X1>X0&&Y1>Y0;}}
  }
  protected sealed class ScreenSource {
    public byte[] Descriptor,Packet;
    public int Orientation;
    public Data[] Items;
    public uint[] Values;
    public List<Contact> Contacts=new List<Contact>();
    public Rectangle Bounds;
    public void ReadFields(bool button,ushort n){
      if(n==0)return;
      var caps=new byte[n*72];
      if((button?HidP_GetButtonCaps(0,caps,ref n,Descriptor):HidP_GetValueCaps(0,caps,ref n,Descriptor))!=Success)return;
      for(int i=0;i<n;i++){
        int o=i*72,page=U(caps,o),link=U(caps,o+6),report=caps[o+2];
        int first=U(caps,o+56),last=caps[o+12]!=0?U(caps,o+58):first;
        if(last<first||last-first>256)continue;
        for(int usage=first;usage<=last;usage++){
          int idx=U(caps,o+68)+usage-first;
          if(idx>=Values.Length)continue;
          var finger=Contacts.Find(p=>p.Link==link&&p.Report==report);
          if(finger==null){finger=new Contact{Link=link,Report=report};Contacts.Add(finger);}
          if(page==13&&usage==0x42)finger.Tip=idx;
          if(page==13&&usage==0x51)finger.ID=idx;
          if(page==1&&usage==0x30){finger.X=idx;finger.X0=I(caps,o+40);finger.X1=I(caps,o+44);}
          if(page==1&&usage==0x31){finger.Y=idx;finger.Y0=I(caps,o+40);finger.Y1=I(caps,o+44);}
        }
      }
    }
    public bool Init(IntPtr h){
      uint size=32;var info=new byte[size];info[0]=32;
      if(GetRawInputDeviceInfoW(h,DeviceInfo,info,ref size)==uint.MaxValue||U(info,20)!=13||U(info,22)!=4)return false;
      Rect display,device;
      if(!GetPointerDeviceRects(h,out device,out display))return false;
      Bounds=Rectangle.FromLTRB(display.L,display.T,display.R,display.B);
      var pointer=new byte[1200];
      if(!GetPointerDevice(h,pointer))return false;
      Orientation=I(pointer,0);
      size=0;GetRawInputDeviceInfoW(h,Preparsed,null,ref size);
      if(size==0||size>1048576)return false;
      Descriptor=new byte[size];var caps=new byte[64];
      if(GetRawInputDeviceInfoW(h,Preparsed,Descriptor,ref size)==uint.MaxValue||HidP_GetCaps(Descriptor,caps)!=Success)return false;
      Packet=new byte[U(caps,4)];
      Items=new Data[U(caps,50)];
      Values=new uint[Items.Length];
      ReadFields(true,U(caps,46));ReadFields(false,U(caps,48));
      Contacts.RemoveAll(p=>!p.Valid);
      return Contacts.Count>0&&Packet.Length>0&&Orientation>=1&&Orientation<=4;
    }
    public bool Decode(){
      uint n=(uint)Items.Length;
      if(HidP_GetData(0,Items,ref n,Descriptor,Packet,(uint)Packet.Length)!=Success)return false;
      Array.Clear(Values,0,Values.Length);
      for(int i=0;i<n;i++)if(Items[i].Index<Values.Length)Values[Items[i].Index]=Items[i].Value;
      return true;
    }
    public Point Position(Contact p){
      double x=(Values[p.X]-p.X0)/(double)(p.X1-p.X0),y=(Values[p.Y]-p.Y0)/(double)(p.Y1-p.Y0);
      double a=Orientation==2?1-y:Orientation==3?1-x:Orientation==4?y:x;
      double b=Orientation==2?x:Orientation==3?1-y:Orientation==4?1-x:y;
      return new Point(Bounds.X+(int)Math.Round(a*(Bounds.Width-1)),Bounds.Y+(int)Math.Round(b*(Bounds.Height-1)));
    }
    public void Check(){
      int passed=0;
      foreach(var p in Contacts){
        if(HidP_InitializeReportForID(0,(byte)p.Report,Descriptor,Packet,(uint)Packet.Length)!=Success)continue;
        var a=new Data[]{new Data{Index=(ushort)p.Tip,Value=1},new Data{Index=(ushort)p.X,Value=(uint)(p.X0+(p.X1-p.X0)/4)},new Data{Index=(ushort)p.Y,Value=(uint)(p.Y0+3*(p.Y1-p.Y0)/4)}};
        uint n=3;
        if(HidP_SetData(0,a,ref n,Descriptor,Packet,(uint)Packet.Length)!=Success||!Decode()||Values[p.Tip]!=1)continue;
        if(Values[p.X]!=a[1].Value||Values[p.Y]!=a[2].Value)continue;
        if(!Bounds.Contains(Position(p)))continue;
        passed++;
      }
      Console.WriteLine("Display {0} rotation {1} slots {2} fixture passes {3} bytes {4}",Bounds,Orientation,Contacts.Count,passed,Packet.Length);
      if(passed!=Contacts.Count)throw new Exception("Descriptor check failed");
    }
  }
  protected readonly Dictionary<IntPtr,ScreenSource> screens=new Dictionary<IntPtr,ScreenSource>();
  protected void Find(){
    screens.Clear();
    uint n=0,size=(uint)Marshal.SizeOf(typeof(RawDevice));
    GetRawInputDeviceList(null,ref n,size);
    var devices=new RawDevice[n];
    if(GetRawInputDeviceList(devices,ref n,size)==uint.MaxValue)return;
    foreach(var d in devices)if(d.Type==2){
      var screen=new ScreenSource();
      if(screen.Init(d.Handle))screens[d.Handle]=screen;
    }
  }
  readonly byte[] input=new byte[65536];
  void Receive(IntPtr raw){
    uint length=(uint)input.Length;
    uint received=GetRawInputData(raw,0x10000003,input,ref length,24);
    if(received<32||received>input.Length)return;
    if(I(input,0)==0&&received>=48){
      // RAWMOUSE button flags. Ignore synthetic mouse events promoted from touch.
      int buttons=U(input,28);
      if((BitConverter.ToUInt32(input,44)&0xffffff00u)!=0xff515700u)
        MouseButtonsChanged(buttons);
      return;
    }
    if(I(input,0)!=2)return;
    ScreenSource panel;
    if(!screens.TryGetValue(new IntPtr(BitConverter.ToInt64(input,8)),out panel))return;
    int size=I(input,24),count=I(input,28);
    if(size!=panel.Packet.Length||count<=0||count>(received-32)/size)return;
    for(int i=0;i<count;i++){
      Buffer.BlockCopy(input,32+size*i,panel.Packet,0,size);
      if(!panel.Decode())continue;
      Emit(panel);
    }
  }
  protected virtual void MouseButtonsChanged(int buttons){}
  protected abstract void Emit(ScreenSource panel);
  protected override void WndProc(ref Message m){
    if(m.Msg==0x00ff)Receive(m.LParam);
    
    base.WndProc(ref m);
  }
  protected bool Register(bool changes=false,bool mouse=false){
    CreateHandle(new CreateParams{Parent=new IntPtr(-3),Caption=GetType().Name});
    Registration digitizer=new Registration{Page=13,Usage=4,Flags=changes?0x2100u:0x100u,Target=Handle};
    uint size=(uint)Marshal.SizeOf(typeof(Registration));
    bool ok=RegisterRawInputDevices(new[]{digitizer},1,size);
    if(mouse){
      var pointer=new Registration{Page=1,Usage=2,Flags=0x100u,Target=Handle};
      ok=RegisterRawInputDevices(new[]{pointer},1,size)||ok;
    }
    return ok;
  }
}
