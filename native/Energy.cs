using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Xml;

static class Energy {
  [StructLayout(LayoutKind.Sequential)]
  struct PowerStatus {public byte ac,flags,level,saver;public uint remaining,full;}
  [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out PowerStatus value);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
  [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root,out IntPtr scheme);
  [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root,ref Guid scheme);
  [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root,ref Guid plan,ref Guid group,ref Guid key,out uint value);
  [DllImport("powrprof.dll")] static extern uint PowerReadDCValueIndex(IntPtr root,ref Guid plan,ref Guid group,ref Guid key,out uint value);
  [DllImport("powrprof.dll")] static extern uint PowerWriteACValueIndex(IntPtr root,ref Guid plan,ref Guid group,ref Guid key,uint value);
  [DllImport("powrprof.dll")] static extern uint PowerWriteDCValueIndex(IntPtr root,ref Guid plan,ref Guid group,ref Guid key,uint value);
  static readonly Guid video=new Guid("7516b95f-f776-4464-8c53-06167f40cc99"),idle=new Guid("3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e");
  static readonly Guid sleep=new Guid("238c9fa8-0aad-41ed-83f4-97be242c8f20"),standby=new Guid("29f6c1db-86da-48c5-9fdb-f2b67b1f44da");
  static readonly Guid saver=new Guid("de830923-a562-41af-a086-e3a2c6bad2da"),threshold=new Guid("e69653ca-cf7f-4f05-aa73-cb833fa90ad4");
  static readonly uint[] seconds={0,15,30,60,120,180,240,300,600,900,1200,1500,1800,2700,3600,7200,10800,14400,18000};
  static readonly uint[] levels={0,10,20,30,40,50,60,70,80,90,100};
  class Setting {
    public Guid group,id;
    public bool ac;
    public Setting(Guid g,Guid k,bool plugged){group=g;id=k;ac=plugged;}
    public uint? Read(Guid plan){
      uint n;
      var err=ac?PowerReadACValueIndex(IntPtr.Zero,ref plan,ref group,ref id,out n):PowerReadDCValueIndex(IntPtr.Zero,ref plan,ref group,ref id,out n);
      return err==0?(uint?)n:null;
    }
    public bool Write(Guid plan,uint n){
      return 0==(ac?PowerWriteACValueIndex(IntPtr.Zero,ref plan,ref group,ref id,n):PowerWriteDCValueIndex(IntPtr.Zero,ref plan,ref group,ref id,n));
    }
  }
  static readonly Dictionary<string,Setting> options=new Dictionary<string,Setting>{
    {"screenAC",new Setting(video,idle,true)},{"screenDC",new Setting(video,idle,false)},
    {"sleepAC",new Setting(sleep,standby,true)},{"sleepDC",new Setting(sleep,standby,false)},
    {"threshold",new Setting(saver,threshold,false)}
  };
  static Guid Plan(){
    IntPtr p;
    if(PowerGetActiveScheme(IntPtr.Zero,out p)!=0||p==IntPtr.Zero)return Guid.Empty;
    try{return (Guid)Marshal.PtrToStructure(p,typeof(Guid));}finally{LocalFree(p);}
  }
  static string Apply(uint old,uint next,Func<bool> same,Func<uint?> read,Func<uint,bool> write,Func<bool> apply){
    if(!same()||read()!=old)return "stale";
    if(old==next)return "ok";
    if(!write(next))return "denied";
    if(same()&&apply()&&same()&&read()==next)return "ok";
    if(read()==next){
      if(!write(old))return "restore";
      if(same()&&!apply())return "restore";
    }
    return "failed";
  }
  static object Settings(string[] args){
    Guid plan=Plan();string status="ok";
    if(args[0]=="set"){
      uint next,prior;Setting option;
      if(args.Length!=5||!options.TryGetValue(args[1],out option)||!uint.TryParse(args[2],out next)||
         !(args[1]=="threshold"?levels:seconds).Contains(next)||!uint.TryParse(args[3],out prior))throw new Exception();
      if(plan==Guid.Empty||args[4]!=plan.ToString())status="stale";
      else status=Apply(prior,next,()=>Plan()==plan,()=>option.Read(plan),n=>option.Write(plan,n),()=>PowerSetActiveScheme(IntPtr.Zero,ref plan)==0);
      plan=Plan();
    }
    PowerStatus p;
    bool valid=GetSystemPowerStatus(out p);
    bool present=valid&&(p.flags!=255?(p.flags&128)==0:p.level<=100);
    return new{status,plan=plan.ToString(),present,seconds,levels,
      values=options.ToDictionary(k=>k.Key,k=>plan==Guid.Empty?null:k.Value.Read(plan)),
      ac=valid&&p.ac<=1?(bool?)(p.ac==1):null,
      saving=valid&&p.saver<=1?(bool?)(p.saver==1):null,
      charging=present&&p.flags!=255?(bool?)((p.flags&8)!=0):null,
      level=present&&p.level<=100?(int?)p.level:null,
      remaining=present&&p.ac==0&&p.remaining>0&&p.remaining<604800?(uint?)p.remaining:null};
  }
  // Export only energy measurements. Never forward the computer or battery identifiers.
  static object History(){
    string file=Path.Combine(Path.GetTempPath(),"dex-energy-"+Guid.NewGuid().ToString("N")+".xml");
    try{
      using(var p=Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"powercfg.exe"),
        "/batteryreport /output \""+file+"\" /xml /duration 3"){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true})){
        if(!p.WaitForExit(12000)){p.Kill();p.WaitForExit();throw new Exception();}
        if(p.ExitCode!=0)throw new Exception();
      }
      var recent=new List<object>();
      var drains=new List<object>();
      using(var reader=XmlReader.Create(file,new XmlReaderSettings{XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit,MaxCharactersInDocument=16000000})){
        while(reader.Read()){
          if(reader.NodeType!=XmlNodeType.Element)continue;
          if(reader.LocalName=="UsageEntry"){
            long ticks,capacity,full,drain;
            if(!long.TryParse(reader["Duration"],out ticks)||ticks<0||!long.TryParse(reader["ChargeCapacity"],out capacity)||
              !long.TryParse(reader["FullChargeCapacity"],out full)||!long.TryParse(reader["Discharge"],out drain))continue;
            recent.Add(new{time=reader["Timestamp"],duration=ticks/10000,ac=reader["Ac"]=="1",kind=reader["EntryType"],
              level=full>0?(double?)capacity*100/full:null,endLevel=full>0?(double?)(capacity-drain)*100/full:null});
          }else if(reader.LocalName=="Drain"){
            long full,charge;
            if(long.TryParse(reader["StartFullChargeCapacity"],out full)&&full>0&&long.TryParse(reader["StartChargeCapacity"],out charge))
              drains.Add(new{time=reader["StartTimestamp"],level=(double)charge*100/full});
          }
        }
      }
      return new{status="ok",recent,drains};
    }finally{if(File.Exists(file))File.Delete(file);}
  }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
  [DllImport("user32.dll",EntryPoint="SendMessageTimeoutW")]
  static extern IntPtr SendMessageTimeout(IntPtr h,uint msg,IntPtr w,IntPtr l,uint flags,uint timeout,out IntPtr result);
  static string Blank(long home,IntPtr foreground,Func<uint,IntPtr,IntPtr,bool> send){
    if(home<=0||foreground.ToInt64()!=home)return "stale";
    // WM_SYSCOMMAND / SC_MONITORPOWER. Do not change the power plan.
    return send(0x0112,new IntPtr(0xf170),new IntPtr(2))?"ok":"failed";
  }
  static object DisplayOff(string arg){
    long home=long.Parse(arg,CultureInfo.InvariantCulture);
    IntPtr desk=GetDesktopWindow();
    return new{status=Blank(home,GetForegroundWindow(),(msg,w,l)=>{
      IntPtr result;
      return desk!=IntPtr.Zero && SendMessageTimeout(desk,msg,w,l,2,2000,out result)!=IntPtr.Zero;
    })};
  }
  static object Test(){
    int sent=0;
    Func<uint,IntPtr,IntPtr,bool> mock=(msg,w,l)=>{sent++;return msg==0x112&&w.ToInt64()==0xf170&&l.ToInt64()==2;};
    if(Blank(0,IntPtr.Zero,mock)!="stale"||Blank(12,new IntPtr(13),mock)!="stale"||sent!=0)throw new Exception();
    if(Blank(12,new IntPtr(12),mock)!="ok"||sent!=1)throw new Exception();
    uint v=240;int changed=0;
    Func<uint,bool> write=n=>{v=n;changed++;return true;};
    if(Apply(240,60,()=>true,()=>v,write,()=>true)!="ok"||v!=60)throw new Exception();
    if(Apply(240,30,()=>true,()=>v,write,()=>true)!="stale"||changed!=1)throw new Exception();
    if(Apply(60,15,()=>false,()=>v,write,()=>true)!="stale"||changed!=1)throw new Exception();
    if(Apply(60,0,()=>true,()=>v,write,()=>v==60)!="failed"||v!=60||changed!=3)throw new Exception();
    if(Apply(60,0,()=>true,()=>v,write,()=>true)!="ok"||v!=0)throw new Exception();
    return new{status="ok"};
  }
  static void Main(string[] args){
    Console.OutputEncoding=new UTF8Encoding(false);
    try{
      var result=args[0]=="display-off"?DisplayOff(args[1]):args[0]=="history"?History():args[0]=="self-test"?Test():Settings(args);
      Console.WriteLine(new JavaScriptSerializer().Serialize(result));
    }catch{Console.WriteLine("{\"status\":\"unavailable\"}");}
  }
}
