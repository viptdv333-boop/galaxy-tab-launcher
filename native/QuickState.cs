using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using Windows.Networking.Connectivity;
using Windows.Networking.NetworkOperators;
using Windows.System.Power;

class QuickState {
  [DllImport("user32.dll")] static extern bool GetAutoRotationState(out uint state);
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags,out uint paths,out uint modes);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags,ref uint paths,[Out] byte[] targets,ref uint modes,[Out] byte[] settings,IntPtr topology);
  // Count active targets rather than logical monitors so clones count as a second screen.
  static bool? SecondDisplay(){
    const uint Active=2;
    uint paths,modes;
    for(int retry=0;retry<2;retry++){
      if(GetDisplayConfigBufferSizes(Active,out paths,out modes)!=0||paths>256||modes>1024||paths==0||modes==0)return null;
      // DISPLAYCONFIG_PATH_INFO and DISPLAYCONFIG_MODE_INFO on Windows x64.
      int result=QueryDisplayConfig(Active,ref paths,new byte[72*paths],ref modes,new byte[64*modes],IntPtr.Zero);
      if(result==0)return paths>1;
      if(result!=122)break;
    }
    return null;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct PowerStatus {
    public byte line,flags,percent,saver;
    public uint life,full;
  }
  [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out PowerStatus status);
  static bool? Saving(){
    PowerStatus power;
    if(GetSystemPowerStatus(out power)&&power.saver<=1)return power.saver==1;
    try{
      var status=PowerManager.EnergySaverStatus;
      if(status==EnergySaverStatus.On)return true;
      if(status==EnergySaverStatus.Off)return false;
    }catch{}
    return null;
  }
  static bool? Rotation(){
    uint bits;
    if(GetAutoRotationState(out bits)){
      if(bits==0)return true;
      if(bits==1)return false;
    }
    return null;
  }
  static bool? Current(NetworkOperatorTetheringManager manager){
    var state=manager.TetheringOperationalState;
    if(state==TetheringOperationalState.On)return true;
    if(state==TetheringOperationalState.Off)return false;
    return null;
  }
  static bool? Hotspot(bool? target,bool confirmed,out string status,out int? clients){
    status="unavailable";clients=null;
    try{
      var profile=NetworkInformation.GetInternetConnectionProfile();
      if(profile==null){status="offline";return null;}
      var capability=NetworkOperatorTetheringManager.GetTetheringCapabilityFromConnectionProfile(profile);
      if(capability!=TetheringCapability.Enabled){status=capability.ToString();return null;}
      var manager=NetworkOperatorTetheringManager.CreateFromConnectionProfile(profile);
      bool? current=Current(manager);
      if(current==null){status="busy";return null;}
      if(target.HasValue&&current!=target){
        if(!target.Value&&!confirmed){
          try{clients=checked((int)manager.ClientCount);}catch{}
          if(clients!=0){status="confirm";return true;}
        }
        var op=target.Value?manager.StartTetheringAsync():manager.StopTetheringAsync();
        for(int k=0;k<120&&op.Status==Windows.Foundation.AsyncStatus.Started;k++)Thread.Sleep(100);
        if(op.Status!=Windows.Foundation.AsyncStatus.Completed){status="pending";return null;}
        var result=op.GetResults();
        for(int k=0;k<12&&Current(manager)==null;k++)Thread.Sleep(100);
        current=Current(manager);
        if(current!=target){status=result.Status.ToString();return current;}
      }
      status="ready";
      if(current==true)try{clients=checked((int)manager.ClientCount);}catch{}
      return current;
    }catch{return null;}
  }
  // Read only when Windows has not yet created the quick settings flyout.
  // The registry is never used to change the radios.
  static bool? Airplane(){
    string status;
    var value=QuickAction.Query("airplane","read",0,out status);
    if(value.HasValue||status!="missing")return value;
    try{
      object stored=Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\RadioManagement\SystemRadioState","",null);
      if(stored is int&&((int)stored==0||(int)stored==1))return (int)stored==1;
    }catch{}
    return null;
  }
  // Only requested by the hotspot details page. Never serialize the access point object.
  static int AccessPoint(string op){
    string name=null,band=null;
    bool? timeout=null;
    int? limit=null;
    try{
      var profile=NetworkInformation.GetInternetConnectionProfile();
      if(profile!=null&&NetworkOperatorTetheringManager.GetTetheringCapabilityFromConnectionProfile(profile)==TetheringCapability.Enabled){
        var manager=NetworkOperatorTetheringManager.CreateFromConnectionProfile(profile);
        try{
          var config=manager.GetCurrentAccessPointConfiguration();
          name=config.Ssid;
          band=config.Band.ToString();
        }catch{}
        try{limit=checked((int)manager.MaxClientCount);}catch{}
        try{
          timeout=NetworkOperatorTetheringManager.IsNoConnectionsTimeoutEnabled();
          if(op!="read"&&timeout!=(op=="1")){
            if(op=="1")NetworkOperatorTetheringManager.EnableNoConnectionsTimeout();
            else NetworkOperatorTetheringManager.DisableNoConnectionsTimeout();
            timeout=NetworkOperatorTetheringManager.IsNoConnectionsTimeoutEnabled();
          }
        }catch{}
      }
    }catch{}
    Console.OutputEncoding=new System.Text.UTF8Encoding(false);
    Console.WriteLine(new JavaScriptSerializer().Serialize(new {name=name,band=band,timeout=timeout,limit=limit}));
    return 0;
  }
  static int Main(string[] args){
    if(args.Length==2&&args[0]=="accesspoint"&&(args[1]=="read"||args[1]=="1"||args[1]=="0"))return AccessPoint(args[1]);
    if(args.Length==2&&args[0]=="return"){
      long handle;
      return long.TryParse(args[1],out handle)&&QuickAction.ReturnToCaller(handle)?0:1;
    }
    if(args.Length==4&&args[0]=="action"&&QuickAction.Allowed(args[1])){
      long window;
      if(!long.TryParse(args[3],out window))return 1;
      string status;
      bool? value=QuickAction.Query(args[1],args[2],window,out status);
      Console.WriteLine(new JavaScriptSerializer().Serialize(new {status=status,value=value}));
      return 0;
    }
    bool? target=null;
    if(args.Length==2&&args[0]=="hotspot"&&(args[1]=="0"||args[1]=="1"))target=args[1]=="1";
    else if(args.Length==2&&args[0]=="hotspot"&&args[1]=="confirmed-off")target=false;
    else if(args.Length!=1||args[0]!="read")return 1;
    string hotspotStatus;int? clients;
    bool? airplane=Airplane();
    bool? hotspot=Hotspot(target,args.Length==2&&args[1]=="confirmed-off",out hotspotStatus,out clients);
    Console.WriteLine(new JavaScriptSerializer().Serialize(new {
      hotspot=hotspot,hotspotStatus=hotspotStatus,clients=clients,
      location=ConsentStatus.Device("location"),airplane=airplane,saver=Saving(),orientation=Rotation(),secondDisplay=SecondDisplay()
    }));
    return 0;
  }
}
