using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using Windows.Devices.Enumeration;
using Windows.Devices.Bluetooth;
using Windows.Networking.Connectivity;

// Never request any profile key. Nearby Wi-Fi enumeration lives only on the Wi-Fi page.
partial class Connections {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Adapter {
    public Guid id;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=256)] public string description;
    public int state;
  }
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Profile {
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=256)] public string name;
    public uint flags;
  }
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Connection {
    public int mode;
    [MarshalAs(UnmanagedType.LPWStr)] public string profile;
    public IntPtr ssid,bssids;
    public int bss;
    public uint flags;
  }
  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint version,IntPtr unused,out uint active,out IntPtr client);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr client,IntPtr unused);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr client,IntPtr unused,out IntPtr data);
  [DllImport("wlanapi.dll")] static extern uint WlanGetProfileList(IntPtr client,ref Guid id,IntPtr unused,out IntPtr data);
  [DllImport("wlanapi.dll")] static extern uint WlanConnect(IntPtr client,ref Guid id,ref Connection c,IntPtr unused);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr memory);
  static readonly IntPtr Nil=IntPtr.Zero;
  static List<T> ListOf<T>(IntPtr data){
    var rows=new List<T>();
    try{
      int size=Marshal.SizeOf(typeof(T)),count=Marshal.ReadInt32(data);
      if(count<0||count>16384)throw new InvalidOperationException();
      for(int i=0;i<count;i++)rows.Add((T)Marshal.PtrToStructure(IntPtr.Add(data,8+i*size),typeof(T)));
      return rows;
    }finally{WlanFreeMemory(data);}
  }
  static string Token(Guid id,string name){
    using(var hash=SHA256.Create())return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(id.ToString("N")+name))).Replace("-","");
  }
  static Dictionary<Guid,string> Active(){
    var active=new Dictionary<Guid,string>();
    foreach(var profile in NetworkInformation.GetConnectionProfiles()){
      try{
        if(profile.IsWlanConnectionProfile&&profile.GetNetworkConnectivityLevel()!=NetworkConnectivityLevel.None)
          active[profile.NetworkAdapter.NetworkAdapterId]=profile.ProfileName;
      }catch{}
    }
    return active;
  }
  static object Wifi(string token,bool brief,bool scan=false){
    var active=Active();
    if(brief)return new {status="ok",name=active.Values.FirstOrDefault()};
    IntPtr client,data;uint version;
    if(WlanOpenHandle(2,Nil,out version,out client)!=0)throw new Exception();
    try{
      if(WlanEnumInterfaces(client,Nil,out data)!=0)throw new Exception();
      var rows=new List<WifiRow>();
      var radios=new List<Radio>();
      string access=token==null?Access():"skip";
      foreach(var adapter in ListOf<Adapter>(data)){
        var id=adapter.id;
        var radio=new Radio{token=Token(id,"adapter:"),name=adapter.description};
        radios.Add(radio);
        if(WlanGetProfileList(client,ref id,Nil,out data)!=0)continue;
        foreach(var profile in ListOf<Profile>(data)){
          var key=Token(id,profile.name);
          string current;
          bool connected=active.TryGetValue(id,out current)&&current==profile.name;
          if(token!=null&&token==key){
            if(!connected){
              var args=new Connection{mode=0,profile=profile.name,bss=1};
              if(WlanConnect(client,ref id,ref args,Nil)!=0)return new {status="error"};
              // WlanConnect acknowledges a request before association finishes.
              for(int i=0;i<32;i++){
                System.Threading.Thread.Sleep(250);
                if(Active().TryGetValue(id,out current)&&current==profile.name){connected=true;break;}
              }
            }
            return new {status=connected?"ok":"unconfirmed"};
          }
          rows.Add(new WifiRow{token=key,adapter=radio.token,name=profile.name,saved=true,connected=connected});
        }
        if(token==null){
          string current;
          if(active.TryGetValue(id,out current)&&!rows.Any(x=>x.adapter==radio.token&&x.connected))
            rows.Add(new WifiRow{token=Token(id,"active:"+current),adapter=radio.token,name=current,connected=true});
          if(access=="allowed"||(access=="prompt"&&scan)){
            var state=Nearby(client,id,radio.token,rows,scan);
            if(state!="ok"||access=="prompt")access=state=="ok"?"allowed":state;
          }
          foreach(var row in rows.Where(x=>x.adapter==radio.token&&x.connected))row.details=Details(id);
        }
      }
      if(token!=null)return new {status="stale"};
      return new {status="ok",items=rows,radios,access};
    }finally{WlanCloseHandle(client,Nil);}
  }
  // An endpoint query by itself can return connections from obsolete radios.
  // Match only physical, paired containers seen by Windows at the same time.
  static HashSet<Guid> ConnectedEndpoints(){
    const string idKey="System.Devices.Aep.ContainerId",state="System.Devices.Aep.IsConnected";
    var ids=new HashSet<Guid>();
    foreach(string selector in new[]{
        BluetoothDevice.GetDeviceSelectorFromConnectionStatus(BluetoothConnectionStatus.Connected),
        BluetoothLEDevice.GetDeviceSelectorFromConnectionStatus(BluetoothConnectionStatus.Connected)}){
      var op=DeviceInformation.FindAllAsync(selector,new[]{idKey,state},DeviceInformationKind.AssociationEndpoint);
      while(op.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(12);
      foreach(var endpoint in op.GetResults()){
        object value,active;Guid id;
        if(endpoint.Properties.TryGetValue(state,out active)&&true.Equals(active)&&
          endpoint.Properties.TryGetValue(idKey,out value)&&Guid.TryParse(Convert.ToString(value),out id)&&id!=Guid.Empty)
          ids.Add(id);
      }
    }
    return ids;
  }
  static object DeviceAction(string token,string permit){
    const string key="System.Devices.Aep.ContainerId";
    var device=Paired().SingleOrDefault(d=>d.token==token);
    if(device==null)return new {status="stale"};
    var endpoints=new Dictionary<string,DeviceInformation>(StringComparer.OrdinalIgnoreCase);
    foreach(var selector in new[]{
        BluetoothDevice.GetDeviceSelectorFromPairingState(true),
        BluetoothLEDevice.GetDeviceSelectorFromPairingState(true)}){
      var op=DeviceInformation.FindAllAsync(selector,new[]{key},DeviceInformationKind.AssociationEndpoint);
      while(op.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(15);
      foreach(var endpoint in op.GetResults()){
        object value; Guid id;
        if(endpoint.Properties.TryGetValue(key,out value)&&Guid.TryParse(Convert.ToString(value),out id)&&
           id!=Guid.Empty&&id==device.id&&endpoint.Pairing.IsPaired)
          endpoints[endpoint.Id]=endpoint;
      }
    }
    if(endpoints.Count!=1)return new {status="unavailable"};
    var item=endpoints.Values.Single();
    var ticket=Token(device.id,device.name+"\n"+item.Id);
    if(permit==null)return new {status="ok",ticket,name=device.name};
    if(ticket!=permit)return new {status="stale"};
    var remove=item.Pairing.UnpairAsync();
    while(remove.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(15);
    var result=remove.GetResults().Status;
    return new {status=result==DeviceUnpairingResultStatus.Unpaired?"ok":
      result==DeviceUnpairingResultStatus.AlreadyUnpaired?"stale":"failed"};
  }
  static BluetoothRow[] Paired(){
    // Endpoint history can contain stale "connected" records for removed adapters.
    // Query local PnP containers, one per physical device. Never merge by display name.
    const string paired="System.Devices.Paired",connected="System.Devices.Connected";
    const string method="System.Devices.DiscoveryMethod";
    const string filter=paired+":=System.StructuredQueryType.Boolean#True AND ("+
      method+":~~\"Bluetooth\" OR "+method+":~~\"Bluetooth Low Energy\")";
    const string categories="System.Devices.CategoryIds";
    var op=DeviceInformation.FindAllAsync(filter,new[]{paired,connected,method,categories},DeviceInformationKind.DeviceContainer);
    while(op.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(15);
    var items=new List<BluetoothRow>();
    HashSet<Guid> live=null;
    bool requested=false;
    foreach(var device in op.GetResults()){
      object pairedValue,connectedValue,discovery;
      if(String.IsNullOrWhiteSpace(device.Name)||!device.Properties.TryGetValue(paired,out pairedValue)||!true.Equals(pairedValue))continue;
      if(!device.Properties.TryGetValue(method,out discovery))continue;
      var protocols=discovery as string[]??new[]{discovery as string};
      if(!protocols.Any(x=>x=="Bluetooth"||x=="Bluetooth Low Energy"))continue;
      bool active=device.Properties.TryGetValue(connected,out connectedValue)&&true.Equals(connectedValue);
      if(active&&!requested){
        requested=true;
        try{live=ConnectedEndpoints();}catch(Exception){live=null;}
      }
      Guid id;
      Guid.TryParse(device.Id,out id);
      bool confirmed=active&&live!=null&&live.Contains(id);
      object raw;
      device.Properties.TryGetValue(categories,out raw);
      items.Add(new BluetoothRow{id=id,name=device.Name,lowEnergy=protocols.Contains("Bluetooth Low Energy"),connected=confirmed,unconfirmed=!confirmed&&(active||!(connectedValue is bool)),
        categories=raw as string[]??new string[0],token=Token(Guid.Empty,device.Id)});
    }
    return items.OrderByDescending(p=>p.connected).ThenBy(p=>p.name).ToArray();
  }
  class BluetoothRow {
    public string name,token;
    [ScriptIgnore] public Guid id;
    public bool connected,unconfirmed,lowEnergy;
    public string[] categories;
  }
  static int Main(string[] args){
    object result;
    try{
      if(args.Length==1&&args[0]=="bluetooth")result=new {status="ok",items=Paired()};
      else if(args.Length==2&&args[0]=="bluetooth-info"&&args[1].Length==64)result=DeviceAction(args[1],null);
      else if(args.Length==3&&args[0]=="unpair"&&args[1].Length==64&&args[2].Length==64)result=DeviceAction(args[1],args[2]);
      else if(args.Length==1&&(args[0]=="wifi"||args[0]=="current"))result=Wifi(null,args[0]=="current");
      else if(args.Length==1&&args[0]=="scan")result=Wifi(null,false,true);
      else if(args.Length==1&&args[0]=="join")result=Join();
      else if(args.Length==2&&args[0]=="connect"&&args[1].Length==64)result=Wifi(args[1],false);
      else return 2;
    }catch(Exception e){result=new {status="error",code=e.HResult};}
    var data=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(result));
    using(var pipe=Console.OpenStandardOutput())pipe.Write(data,0,data.Length);
    return 0;
  }
}
