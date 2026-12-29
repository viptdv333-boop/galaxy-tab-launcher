using System;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;

partial class Peripherals {
  [StructLayout(LayoutKind.Sequential)]
  struct Printer {
    public IntPtr server,name,share,port,driver,comment,location,devMode,separator,processor,dataType,parameters,security;
    public uint attributes,priority,defaultPriority,start,until,status,jobs,ppm;
  }
  [DllImport("winspool.drv",CharSet=CharSet.Unicode,SetLastError=true)]
  static extern bool EnumPrintersW(uint flags,string server,uint level,IntPtr buffer,uint size,out uint needed,out uint returned);
  [DllImport("winspool.drv",CharSet=CharSet.Unicode)]
  static extern bool GetDefaultPrinterW(StringBuilder name,ref uint size);
  [DllImport("winspool.drv",CharSet=CharSet.Unicode)]
  static extern bool SetDefaultPrinterW(string name);
  static string DefaultName(){
    uint n=2048;
    var s=new StringBuilder((int)n);
    return GetDefaultPrinterW(s,ref n)?s.ToString():null;
  }
  static string PrinterState(Printer p){
    if((p.attributes&1024)!=0||(p.status&128)!=0)return "offline";
    if((p.status&1)!=0)return "paused";
    if((p.status&8)!=0)return "jam";
    if((p.status&16)!=0)return "paper";
    if((p.status&0x40000)!=0)return "toner";
    if((p.status&0x100002)!=0)return "error";
    if((p.status&1024)!=0)return "printing";
    if((p.status&512)!=0)return "busy";
    if((p.status&0x20000)!=0)return "low";
    return "installed";
  }
  static object Printers(string target){
    const uint flags=6; // Local queues and the current user's installed connections only.
    uint bytes,count;
    bool empty=EnumPrintersW(flags,null,2,IntPtr.Zero,0,out bytes,out count);
    if(!empty&&Marshal.GetLastWin32Error()!=122)throw new InvalidOperationException();
    if(bytes>16777216)throw new InvalidOperationException();
    var rows=new List<object>();
    string selected=null;
    var block=Marshal.AllocHGlobal((int)bytes);
    try{
      if(bytes>0&&!EnumPrintersW(flags,null,2,block,bytes,out bytes,out count))throw new InvalidOperationException();
      int stride=Marshal.SizeOf(typeof(Printer));
      if(count>bytes/stride)throw new InvalidOperationException();
      for(int n=0;n<count;n++){
        var p=(Printer)Marshal.PtrToStructure(IntPtr.Add(block,n*stride),typeof(Printer));
        var name=Marshal.PtrToStringUni(p.name);
        if(String.IsNullOrWhiteSpace(name))continue;
        var id=Convert.ToBase64String(Encoding.UTF8.GetBytes(name));
        if(id==target)selected=name;
        rows.Add(new {id=id,name=name,driver=Marshal.PtrToStringUni(p.driver),jobs=p.jobs,state=PrinterState(p)});
      }
    }finally{Marshal.FreeHGlobal(block);}
    if(target!=null&&(selected==null||!SetDefaultPrinterW(selected)))return new {ok=false};
    var current=DefaultName();
    return new {ok=target==null||String.Equals(current,selected,StringComparison.OrdinalIgnoreCase),items=rows,primary=current};
  }
}