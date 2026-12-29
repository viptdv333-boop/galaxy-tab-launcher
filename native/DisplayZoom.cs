using System;
using System.Linq;
using System.Runtime.InteropServices;

static partial class Displays {
  [StructLayout(LayoutKind.Sequential)]
  struct Pt { public int x,y; }
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Pt point,int flags);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr monitor,int kind,out uint x,out uint y);
  static readonly int[] factors={100,125,150,175,200,225,250,300,350,400,450,500};
  // Windows' relative scale packets are not a public contract. Only offer editing
  // when both the reported range and the independently measured DPI agree.
  sealed class Zoom {
    public int value,recommended;
    public int[] options;
  }
  static int Effective(Screen s){
    var saved=SetThreadDpiAwarenessContext(new IntPtr(-4));
    if(saved==IntPtr.Zero)return 0;
    try{
      var m=s.current;
      var monitor=MonitorFromPoint(new Pt{x=m.x+m.w/2,y=m.y+m.h/2},0);
      uint x,y;
      if(monitor==IntPtr.Zero||GetDpiForMonitor(monitor,0,out x,out y)!=0||x!=y)return 0;
      return (int)Math.Round(x*100.0/96);
    }finally{SetThreadDpiAwarenessContext(saved);}
  }
  static Zoom Range(int low,int current,int high,int measured){
    if(low>0||low<=-factors.Length||high<0||high>=factors.Length||high-low>=factors.Length||current<low||current>high)return null;
    if(factors[current-low]!=measured)return null;
    return new Zoom{value=measured,recommended=factors[-low],options=factors.Take(high-low+1).ToArray()};
  }
  static Zoom ReadZoom(Screen s){
    try{
      var b=Info(s.source,0,-3,32);
      return Range(BitConverter.ToInt32(b,20),BitConverter.ToInt32(b,24),BitConverter.ToInt32(b,28),Effective(s));
    }catch{return null;}
  }
  [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo([In] byte[] header);
  static bool SetZoom(Screen s,Zoom scale,int wanted){
    int pos=Array.IndexOf(scale.options,wanted);
    int recommended=Array.IndexOf(scale.options,scale.recommended);
    if(pos<0||recommended<0)return false;
    var packet=new byte[24];
    BitConverter.GetBytes(-4).CopyTo(packet,0);
    BitConverter.GetBytes(packet.Length).CopyTo(packet,4);
    s.source.CopyTo(packet,8);
    BitConverter.GetBytes(pos-recommended).CopyTo(packet,20);
    return DisplayConfigSetDeviceInfo(packet)==0;
  }
  static Zoom SameScreen(Screen original){
    var s=Read(false).Find(item=>item.device==original.device&&item.identity==original.identity&&item.source.SequenceEqual(original.source));
    if(s==null)throw new Exception("stale");
    return ReadZoom(s);
  }
  static Zoom AwaitZoom(Screen screen,int expected){
    Zoom actual=null;
    for(int i=0;i<18;i++){
      if(i!=0)System.Threading.Thread.Sleep(85);
      actual=SameScreen(screen);
      if(actual!=null&&actual.value==expected)return actual;
    }
    return actual;
  }
  static void ZoomTrial(Screen s,int before,int wanted,bool test){
    var zoom=SameScreen(s);
    if(zoom==null||zoom.value!=before)throw new Exception("stale");
    if(!zoom.options.Contains(wanted))throw new Exception("mode");
    if(before==wanted)throw new Exception("unchanged");
    if(test){Send(new{ok=true});return;}
    var kept=TryScale(zoom,wanted,(z,n)=>SetZoom(s,z,n),n=>AwaitZoom(s,n),Confirm);
    Send(new{kept});
  }
  static bool TryScale(Zoom zoom,int wanted,Func<Zoom,int,bool> write,Func<int,Zoom> read,Func<bool> confirm){
    int before=zoom.value;
    return Preview(
      ()=>write(zoom,wanted),
      ()=>{
        var now=read(wanted);
        if(now==null||now.value!=wanted)throw new Exception("apply");
        return confirm();
      },
      ()=>{
        var now=read(wanted);
        return now!=null&&now.value==wanted;
      },
      ()=>{
        // The driver stores scale immediately. Do not undo a later manual change.
        var current=read(wanted);
        if(current!=null&&current.value==before)return;
        if(current!=null&&current.value!=wanted)throw new Exception("stale");
        if(!write(current??zoom,before))throw new Exception("restore");
        var restored=read(before);
        if(restored==null||restored.value!=before)throw new Exception("restore");
      });
  }
  static void TestZoom(){
    foreach(string scenario in new[]{"keep","timeout","abort","external","unplug","denied","driver"}){
      int actual=200,writes=0;
      bool present=true,saved=false;
      Func<int,Zoom> read=n=>{
        if(!present)throw new Exception("stale");
        return Range(-4,(actual-200)/25,2,actual);
      };
      string error=null;
      try{
        saved=TryScale(read(200),225,(z,n)=>{
          writes++;
          if(scenario=="denied")return false;
          if(scenario!="driver")actual=n;
          return true;
        },read,()=>{
          if(scenario=="abort")throw new Exception("closed");
          if(scenario=="external")actual=150;
          if(scenario=="unplug")present=false;
          return scenario=="keep";
        });
      }catch(Exception e){error=e.Message;}
      var expected=scenario=="denied"||scenario=="driver"?"apply":scenario=="unplug"||scenario=="external"?"stale":scenario=="abort"?"closed":null;
      if(saved!=(scenario=="keep")||error!=expected||writes!=(scenario=="timeout"||scenario=="abort"?2:1)||
         actual!=(scenario=="external"?150:saved||!present?225:200))throw new Exception("trial-"+scenario);
    }
    var ok=Range(-4,1,2,225);
    if(ok==null||ok.recommended!=200||ok.options.Length!=7||ok.value!=225||
       Range(-4,1,2,200)!=null||Range(-4,3,2,275)!=null||Range(-4,-5,2,100)!=null||
       Range(-4,0,30,200)!=null||Range(int.MinValue,0,1,200)!=null)throw new Exception("zoom");
  }
}
