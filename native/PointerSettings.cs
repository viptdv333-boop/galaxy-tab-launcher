using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Use WinUser.h, TOUCHPAD_PARAMETERS_VERSION_1. One operation updates a single
// field of a fresh snapshot, preserving driver-specific and reserved bits.
static class PointerSettings {
  [StructLayout(LayoutKind.Sequential)]
  struct Pad {
    public uint version,contacts,legacyFeatures,status,options;
    public int sensitivity,speed,feedback,force,width,height;
    public bool Present {get{return (status&1)!=0;}}
  }
  [DllImport("user32.dll")] static extern int GetKeyboardLayoutList(int count,[Out] IntPtr[] values);
  static string[] Layouts(){
    var languages=new List<string>();
    IntPtr[] layouts=new IntPtr[128];
    int count=GetKeyboardLayoutList(layouts.Length,layouts);
    for(int i=0;i<count;i++)try{
      var lang=System.Globalization.CultureInfo.GetCultureInfo((int)(layouts[i].ToInt64()&65535)).Name;
      if(lang.Length>0&&!languages.Contains(lang))languages.Add(lang);
    }catch(System.Globalization.CultureNotFoundException){}
    return languages.ToArray();
  }
  const uint Broadcast=3;
  [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
  static extern bool Spi(uint action,uint arg,ref Pad value,uint flags);
  [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
  static extern bool Spi(uint action,uint arg,[In,Out] int[] value,uint flags);
  [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
  static extern bool Spi(uint action,uint arg,IntPtr value,uint flags);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
  static readonly uint PadSize=(uint)Marshal.SizeOf(typeof(Pad));
  static readonly Dictionary<string,uint> Options=new Dictionary<string,uint>{
    {"keep",1},{"tap",4},{"drag",8},{"twoTap",16},{"rightZone",32},
    {"pan",128},{"zoom",256},{"reverse",512}
  };
  static bool ReadPad(out Pad pad){
    pad=new Pad{version=1};
    return PadSize==44&&Spi(0xae,PadSize,ref pad,0)&&pad.version==1;
  }
  static Dictionary<string,int> Read(){
    var data=new Dictionary<string,int>();
    int[] n=new int[3];
    if(Spi(0x16,0,n,0))data["delay"]=n[0];
    if(Spi(0x0a,0,n,0))data["rate"]=n[0];
    if(Spi(0x70,0,n,0))data["speed"]=n[0];
    if(Spi(0x68,0,n,0))data["lines"]=n[0];
    if(Spi(3,0,n,0))data["precision"]=n[2]==0?0:1;
    data["swap"]=GetSystemMetrics(23)!=0?1:0;
    Pad p;
    if(ReadPad(out p)){
      data["present"]=p.Present?1:0;
      data["legacy"]=(p.status&2)!=0?1:0;
      if(p.Present){
        data["padEnabled"]=(p.status&8)!=0?1:0;
        data["active"]=(p.status&16)!=0?1:0;
        data["sensitivity"]=p.sensitivity;
        data["padSpeed"]=p.speed;
        foreach(var opt in Options)data[opt.Key]=(p.options&opt.Value)!=0?1:0;
      }
    }
    return data;
  }
  static bool Apply(string key,int value){
    bool bit=value==0||value==1;
    switch(key){
      case "delay":return value>=0&&value<=3&&Spi(0x17,(uint)value,IntPtr.Zero,Broadcast);
      case "rate":return value>=0&&value<=31&&Spi(0x0b,(uint)value,IntPtr.Zero,Broadcast);
      case "speed":return value>=1&&value<=20&&Spi(0x71,0,new IntPtr(value),Broadcast);
      case "lines":return (value==-1||(value>=0&&value<=100))&&Spi(0x69,unchecked((uint)value),IntPtr.Zero,Broadcast);
      case "swap":return bit&&Spi(0x21,(uint)value,IntPtr.Zero,Broadcast);
      case "precision":{
        int[] n=new int[3];
        if(!bit||!Spi(3,0,n,0))return false;
        if(n[2]==0&&value==1&&n[0]==0&&n[1]==0){n[0]=6;n[1]=10;}
        n[2]=value;
        return Spi(4,0,n,Broadcast);
      }
    }
    Pad p;
    if(!ReadPad(out p)||!p.Present)return false;
    uint mask;
    if(key=="padSpeed"&&value>=1&&value<=20)p.speed=value;
    else if(key=="sensitivity"&&value>=0&&value<=4)p.sensitivity=value;
    else if(bit&&Options.TryGetValue(key,out mask))p.options=value==1?p.options|mask:p.options&~mask;
    else return false;
    return Spi(0xaf,PadSize,ref p,Broadcast);
  }
  static int Main(string[] args){
    bool ok=true;
    int value,actual;
    if(args.Length==2&&Int32.TryParse(args[1],out value)){
      var before=Read();
      ok=before.TryGetValue(args[0],out actual)&&(value==actual||Apply(args[0],value));
    }else if(args.Length!=1||args[0]!="read")return 1;
    var data=Read();
    if(args.Length==2)ok=ok&&data.TryGetValue(args[0],out actual)&&actual.ToString()==args[1];
    Console.WriteLine(new JavaScriptSerializer().Serialize(new {ok=ok,data=data,languages=Layouts()}));
    return 0;
  }
}
