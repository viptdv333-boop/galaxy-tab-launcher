using System;
using System.Text;
using System.Web.Script.Serialization;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;

partial class Peripherals {
  [StructLayout(LayoutKind.Sequential)] struct Device {
    public int size;
    public Guid deviceClass;
    public uint id;
    public IntPtr reserved;
  }
  [StructLayout(LayoutKind.Sequential)] struct Key {
    public Guid guid; public uint pid;
  }
  [DllImport("setupapi.dll", CharSet=CharSet.Unicode)]
  static extern IntPtr SetupDiGetClassDevsW(IntPtr cls,string filter,IntPtr owner,uint flags);
  [DllImport("setupapi.dll",SetLastError=true)]
  static extern bool SetupDiEnumDeviceInfo(IntPtr set,uint index,ref Device dev);
  [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
  [DllImport("setupapi.dll",CharSet=CharSet.Unicode)]
  static extern bool SetupDiGetDeviceRegistryPropertyW(IntPtr set,ref Device dev,uint key,out uint type,[Out] byte[] data,uint size,out uint needed);
  [DllImport("setupapi.dll",CharSet=CharSet.Unicode)]
  static extern bool SetupDiGetDevicePropertyW(IntPtr set,ref Device dev,ref Key key,out uint type,[Out] byte[] data,uint size,out uint needed,uint flags);
  [DllImport("cfgmgr32.dll",CharSet=CharSet.Unicode)]
  static extern uint CM_Get_Device_IDW(uint id,StringBuilder text,uint size,uint flags);
  [DllImport("cfgmgr32.dll")] static extern uint CM_Get_Parent(out uint parent,uint dev,uint flags);
  [DllImport("cfgmgr32.dll")] static extern uint CM_Get_DevNode_Status(out uint status,out uint problem,uint dev,uint flags);
  static string Property(IntPtr set,Device dev,int prop){
    var b=new byte[2048];uint type,size;
    var key=new Key{guid=new Guid("540b947e-8b40-45bc-a8a2-6a0b894cbda2"),pid=4};
    bool ok=prop<0?SetupDiGetDevicePropertyW(set,ref dev,ref key,out type,b,(uint)b.Length,out size,0)&&type==18:
      SetupDiGetDeviceRegistryPropertyW(set,ref dev,(uint)prop,out type,b,(uint)b.Length,out size)&&type==1;
    return ok&&size<=b.Length?Encoding.Unicode.GetString(b,0,(int)size).TrimEnd('\0').Trim():"";
  }
  static string Instance(uint id){
    var name=new StringBuilder(512);
    return CM_Get_Device_IDW(id,name,512,0)==0?name.ToString().ToUpperInvariant():"";
  }
  // Only enumerate local, presently enumerated USB devices. A composite device
  // belongs to the nearest non-interface USB parent. No serials leave this process.
  static object Usb(){
    IntPtr set=SetupDiGetClassDevsW(IntPtr.Zero,null,IntPtr.Zero,6);
    if(set==new IntPtr(-1))throw new InvalidOperationException();
    try{
      var nodes=new Dictionary<uint,Device>();
      var parents=new Dictionary<uint,uint>();
      var roots=new HashSet<uint>();
      for(uint i=0;;i++){
        Device node=new Device{size=Marshal.SizeOf(typeof(Device))};
        if(!SetupDiEnumDeviceInfo(set,i,ref node)){
          if(Marshal.GetLastWin32Error()!=259)throw new InvalidOperationException();
          break;
        }
        uint parent;
        if(CM_Get_Parent(out parent,node.id,0)==0)parents[node.id]=parent;
        nodes[node.id]=node;
        string path=Instance(node.id);
        if(path.StartsWith(@"USB\VID_")&&!path.Split('\\')[1].Contains("&MI_"))roots.Add(node.id);
      }
      var devices=new List<object>();
      foreach(uint root in roots){
        Device node=nodes[root];
        string name=Property(set,node,-1);
        string desc=Property(set,node,0),vendor=Property(set,node,11);
        if(name=="")name=Property(set,node,12);
        if(name==""||name=="hub"||name=="Keyboard for Windows"||name=="Mouse for Windows"||name=="Vendor for Windows")name=desc;
        if(name=="")name="USB";
        var categories=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach(var n in nodes.Values){
          uint parent=n.id;
          for(int level=0;level<12;level++){
            if(parent==root){
              string cls=Property(set,n,7);
              if(cls!="")categories.Add(cls);
              break;
            }
            if(roots.Contains(parent)||!parents.TryGetValue(parent,out parent))break;
          }
        }
        uint status,problem;
        bool known=CM_Get_DevNode_Status(out status,out problem,root,0)==0;
        string state=!known?"unknown":problem==22?"disabled":problem!=0?"problem":(status&8)!=0?"active":"present";
        devices.Add(new {id="usb-"+root,name=name,description=desc,vendor=vendor,classes=categories.ToArray(),state=state});
      }
      return new {items=devices};
    }finally{SetupDiDestroyDeviceInfoList(set);}
  }
  static int Main(string[] args){
    if(args.Length!=1)return 1;
    Console.OutputEncoding=new UTF8Encoding(false);
    try{
      object result;
      if(args[0]=="usb")result=Usb();
      else if(args[0]=="printers")result=Printers(null);
      else if(args[0]=="default"){
        var target=Console.ReadLine();
        if(String.IsNullOrEmpty(target)||target.Length>4096)return 1;
        result=Printers(target);
      }
      else return 1;
      Console.WriteLine(new JavaScriptSerializer().Serialize(result));
      return 0;
    }catch{return 2;}
  }
}
