using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Windows.Networking.Connectivity;
using Windows.Security.Authorization.AppCapabilityAccess;

partial class Connections {
  class WifiRow {
    public string name,token,adapter,security;
    public bool connected,saved,nearby;
    public int? signal;
    public object details;
  }
  class Radio { public string name,token; }
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Network {
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=256)]public string profile;
    public uint length;
    [MarshalAs(UnmanagedType.ByValArray,SizeConst=32)]public byte[] ssid;
    public uint bss,count,connectable,reason,types;
    [MarshalAs(UnmanagedType.ByValArray,SizeConst=8)]public uint[] phys;
    public uint more,signal,secured,auth,cipher,flags,reserved;
  }
  [DllImport("wlanapi.dll")]static extern uint WlanGetAvailableNetworkList(IntPtr session,ref Guid id,uint flags,IntPtr unused,out IntPtr data);
  [DllImport("wlanapi.dll")]static extern uint WlanScan(IntPtr session,ref Guid id,IntPtr ssid,IntPtr ie,IntPtr unused);
  [DllImport("wlanapi.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
  static extern uint WlanSaveTemporaryProfile(IntPtr session,ref Guid id,string profile,string descriptor,uint flags,bool overwrite,IntPtr unused);
  static string Access(){
    // Never raise a permission prompt on a timer or a passive status read.
    try{
      foreach(var key in new[]{@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location",
          @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location",
          @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location\NonPackaged"})
        if(String.Equals("Deny",Microsoft.Win32.Registry.GetValue(key,"Value",null) as string,StringComparison.OrdinalIgnoreCase))return "denied";
      var state=AppCapability.Create("location").CheckAccess();
      if(state==AppCapabilityAccessStatus.Allowed)return "allowed";
      if(state==AppCapabilityAccessStatus.UserPromptRequired)return "prompt";
      return "denied";
    }catch{return "prompt";}
  }
  static object Details(Guid id){
    try{
      var info=NetworkInterface.GetAllNetworkInterfaces().First(n=>new Guid(n.Id)==id);
      var ip=info.GetIPProperties();
      var link=NetworkInformation.GetConnectionProfiles().First(p=>p.IsWlanConnectionProfile&&p.NetworkAdapter.NetworkAdapterId==id);
      return new {internet=link.GetNetworkConnectivityLevel()==NetworkConnectivityLevel.InternetAccess,
        speed=info.Speed>0?info.Speed/1000000L:0,security=link.NetworkSecuritySettings.NetworkAuthenticationType.ToString(),
        address=ip.UnicastAddresses.Where(v=>v.Address.AddressFamily==AddressFamily.InterNetwork).Select(v=>v.Address.ToString()).FirstOrDefault(),
        gateway=ip.GatewayAddresses.Where(v=>v.Address.AddressFamily==AddressFamily.InterNetwork).Select(v=>v.Address.ToString()).FirstOrDefault(),
        dns=ip.DnsAddresses.Where(v=>v.AddressFamily==AddressFamily.InterNetwork).Select(v=>v.ToString()).Take(2).ToArray()};
    }catch{return null;}
  }
  static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
  static bool ValidName(string name){
    try{return !String.IsNullOrWhiteSpace(name)&&!name.Any(Char.IsControl)&&Utf8.GetByteCount(name)<=32&&System.Xml.XmlConvert.VerifyXmlChars(name)==name;}
    catch{return false;}
  }
  static string Security(Network n){
    if(n.secured==0&&n.auth==1&&n.cipher==0)return "open";
    if(n.secured==1&&n.cipher==4){
      if(n.auth==7)return "wpa2";
      if(n.auth==9)return "wpa3";
    }
    return "system";
  }
  static string Nearby(IntPtr session,Guid id,string adapter,List<WifiRow> rows,bool refresh){
    if(refresh){
      uint rc=WlanScan(session,ref id,Nil,Nil,Nil);
      if(rc==5)return "denied";
      if(rc==0)System.Threading.Thread.Sleep(2200);
    }
    IntPtr data;
    var code=WlanGetAvailableNetworkList(session,ref id,0,Nil,out data);
    if(code!=0)return code==5?"denied":"failed";
    Merge(rows,ListOf<Network>(data),id,adapter);
    return "ok";
  }
  static void Merge(List<WifiRow> rows,List<Network> nets,Guid id,string adapter){
    foreach(var net in nets.OrderByDescending(n=>(n.flags&1)!=0).ThenByDescending(n=>n.signal)){
      if(net.bss!=1||net.length==0||net.length>32||net.count==0)continue;
      string name;
      try{name=Utf8.GetString(net.ssid,0,(int)net.length);}catch{continue;}
      if(!ValidName(name))continue;
      var type=Security(net);
      var row=String.IsNullOrEmpty(net.profile)?null:rows.Find(x=>x.adapter==adapter&&x.name==net.profile);
      if(row==null){
        row=rows.Find(x=>x.adapter==adapter&&x.connected&&x.name==name&&(net.flags&1)!=0);
        if(row==null){
          var key=Token(id,"near:"+type+":"+name);
          if(rows.Any(x=>x.token==key))continue;
          row=new WifiRow{name=name,token=key,adapter=adapter};
          rows.Add(row);
        }
      }
      if(row.nearby)continue;
      row.nearby=true;row.signal=(int)Math.Min(100u,net.signal);
      row.security=net.connectable==0?"system":type;
      row.connected=row.connected||(net.flags&1)!=0;
    }
  }
  // Credentials arrive on a private stdin pipe, never in arguments or on disk.
  class Request {
    public string adapter{get;set;} public string name{get;set;} public string security{get;set;}
    public string password{get;set;} public bool save{get;set;} public bool hidden{get;set;}
  }
  static string ProfileXml(Request input){
    bool open=input.security=="open";
    if(!ValidName(input.name)||(!open&&input.security!="wpa2"&&input.security!="wpa3"))return null;
    if(!open&&(String.IsNullOrEmpty(input.password)||input.password.Length<8||input.password.Length>63||
      input.password.Any(c=>c<32||c>126)))return null;
    if(open&&!String.IsNullOrEmpty(input.password))return null;
    string name=System.Security.SecurityElement.Escape(input.name);
    string hex=BitConverter.ToString(Utf8.GetBytes(input.name)).Replace("-","");
    return "<WLANProfile xmlns=\"http://www.microsoft.com/networking/WLAN/profile/v1\"><name>"+name+"</name>"+
      "<SSIDConfig><SSID><hex>"+hex+"</hex></SSID>"+(input.hidden?"<nonBroadcast>true</nonBroadcast>":"")+"</SSIDConfig>"+
      "<connectionType>ESS</connectionType><connectionMode>"+(input.save?"auto":"manual")+"</connectionMode>"+
      "<MSM><security><authEncryption><authentication>"+(open?"open":input.security=="wpa3"?"WPA3SAE":"WPA2PSK")+
      "</authentication><encryption>"+(open?"none":"AES")+"</encryption><useOneX>false</useOneX></authEncryption>"+
      (open?"":"<sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>"+
       System.Security.SecurityElement.Escape(input.password)+"</keyMaterial></sharedKey>")+
      "</security></MSM></WLANProfile>";
  }
  static object Join(){
    string payload;
    using(var reader=new System.IO.StreamReader(Console.OpenStandardInput(),Utf8))payload=reader.ReadToEnd();
    if(payload.Length>2048)return new {status="invalid"};
    var request=new JavaScriptSerializer().Deserialize<Request>(payload);
    var xml=ProfileXml(request);
    if(xml==null)return new {status="invalid"};
    IntPtr session,data;uint version;
    if(WlanOpenHandle(2,Nil,out version,out session)!=0)throw new Exception();
    try{
      if(WlanEnumInterfaces(session,Nil,out data)!=0)throw new Exception();
      foreach(var radio in ListOf<Adapter>(data)){
        var id=radio.id;
        if(Token(id,"adapter:")!=request.adapter)continue;
        if(WlanGetProfileList(session,ref id,Nil,out data)!=0)continue;
        if(ListOf<Profile>(data).Any(p=>p.name==request.name))return new {status="exists"};
        if(Matches(id,request))return new {status="active"};
        var args=new Connection{mode=1,profile=xml,bss=1};
        if(WlanConnect(session,ref id,ref args,Nil)!=0)return new {status="error"};
        for(int i=0;i<48;i++){
          System.Threading.Thread.Sleep(250);
          if(!Matches(id,request))continue;
          bool saved=request.save&&WlanSaveTemporaryProfile(session,ref id,request.name,null,2,false,Nil)==0;
          return new {status="ok",saved};
        }
        return new {status="unconfirmed"};
      }
      return new {status="stale"};
    }finally{WlanCloseHandle(session,Nil);}
  }
  static bool Matches(Guid id,Request input){
    foreach(var link in NetworkInformation.GetConnectionProfiles()){
      try{
        if(!link.IsWlanConnectionProfile||link.NetworkAdapter.NetworkAdapterId!=id||
          link.GetNetworkConnectivityLevel()==NetworkConnectivityLevel.None||
          link.WlanConnectionProfileDetails.GetConnectedSsid()!=input.name)continue;
        var auth=link.NetworkSecuritySettings.NetworkAuthenticationType;
        return auth==(input.security=="open"?NetworkAuthenticationType.Open80211:
          input.security=="wpa2"?NetworkAuthenticationType.RsnaPsk:NetworkAuthenticationType.Wpa3Sae);
      }catch{}
    }
    return false;
  }
}
