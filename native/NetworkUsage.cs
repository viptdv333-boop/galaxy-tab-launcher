using System;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using Windows.Networking.Connectivity;
using NetworkInformation=Windows.Networking.Connectivity.NetworkInformation;
using Windows.Foundation;
using System.Threading;
using System.Web.Script.Serialization;

class Traffic {
  static T Wait<T>(IAsyncOperation<T> op){
    for(int n=0;n<150&&op.Status==AsyncStatus.Started;n++)Thread.Sleep(20);
    if(op.Status==AsyncStatus.Started){op.Cancel();throw new TimeoutException();}
    return op.GetResults();
  }
  static readonly JavaScriptSerializer json=new JavaScriptSerializer();
  static string Token(ConnectionProfile p){
    return Convert.ToBase64String(Encoding.UTF8.GetBytes(p.NetworkAdapter.NetworkAdapterId.ToString()+"|"+p.ProfileName));
  }
  static object Info(ConnectionProfile p,bool primary){
    string name=p.ProfileName;
    var adapter=p.NetworkAdapter;
    uint type=adapter.IanaInterfaceType;
    string kind=p.IsWlanConnectionProfile?"wifi":p.IsWwanConnectionProfile?"mobile":type==6?"ethernet":type==53||type==131?"virtual":"other";
    var level=p.GetNetworkConnectivityLevel();
    string cost=null;
    try{cost=p.GetConnectionCost().NetworkCostType.ToString();}catch{}
    return new {id=Token(p),name=name,kind=kind,level=level.ToString(),cost=cost,primary=primary};
  }
  static object Details(ConnectionProfile p){
    try{
      if(p.GetNetworkConnectivityLevel()==NetworkConnectivityLevel.None)return null;
      var id=p.NetworkAdapter.NetworkAdapterId;
      foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()){
        Guid parsed;
        if(!Guid.TryParse(nic.Id,out parsed)||parsed!=id||nic.OperationalStatus!=OperationalStatus.Up)continue;
        var info=nic.GetIPProperties();
        var ipv4=new List<string>();var ipv6=new List<string>();
        foreach(var a in info.UnicastAddresses){
          if(a.Address.AddressFamily==AddressFamily.InterNetwork)ipv4.Add(a.Address.ToString());
          if(a.Address.AddressFamily==AddressFamily.InterNetworkV6&&!a.Address.IsIPv6LinkLocal)ipv6.Add(a.Address.ToString());
        }
        var dns=new List<string>();foreach(var a in info.DnsAddresses)dns.Add(a.ToString());
        var gateway=new List<string>();foreach(var a in info.GatewayAddresses)gateway.Add(a.Address.ToString());
        var ip=info.GetIPv4Properties();
        return new {adapter=nic.Description,speed=nic.Speed,ipv4=ipv4,ipv6=ipv6,gateway=gateway,dns=dns,dhcp=ip==null?(bool?)null:ip.IsDhcpEnabled};
      }
    }catch{}
    return null;
  }
  static string AppName(AttributedNetworkUsage app){
    // Attribution IDs can be absolute NT paths. Keep only the app label.
    string s=app.AttributionName;
    if(String.IsNullOrWhiteSpace(s))s=app.AttributionId;
    if(String.IsNullOrWhiteSpace(s))return null;
    s=s.Trim().Replace('/','\\');
    s=s.Substring(s.LastIndexOf('\\')+1);
    if(s.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))s=s.Substring(0,s.Length-4);
    if(s.Contains("_")&&s.Contains("."))s=s.Split('_')[0];
    if(s.StartsWith("S-1-",StringComparison.OrdinalIgnoreCase)||s==""||s.Length>150)return null;
    return s;
  }
  static long Ms(DateTimeOffset dt){return dt.ToUnixTimeMilliseconds();}
  static object Report(ConnectionProfile p,int days){
    var end=DateTimeOffset.Now;
    var start=new DateTimeOffset(end.LocalDateTime.Date.AddDays(1-days));
    var states=new NetworkUsageStates{Roaming=TriStates.DoNotCare,Shared=TriStates.DoNotCare};
    var points=new List<object>();var apps=new List<object>();
    bool available=false,attributed=false;
    try{
      var usage=Wait(p.GetNetworkUsageAsync(start,end,DataUsageGranularity.PerHour,states));
      // Walk actual elapsed time, then bucket by local date so DST transitions
      // don't insert an hour or shift the following day.
      int n=0;
      foreach(var item in usage){
        var at=start.AddHours(n++);
        if(at>=end)break;
        points.Add(new {at=Ms(at),rx=item.BytesReceived,tx=item.BytesSent,connected=item.ConnectionDuration.Ticks>0});
      }
      available=usage.Count!=0;
    }catch{}
    try{
      var rows=Wait(p.GetAttributedNetworkUsageAsync(start,end,states));
      foreach(var a in rows){
        string name=AppName(a);
        if(name!=null&&(a.BytesReceived!=0||a.BytesSent!=0))
          apps.Add(new {name=name,rx=a.BytesReceived,tx=a.BytesSent});
      }
      attributed=true;
    }catch{}
    return new {start=Ms(start),end=Ms(end),available=available,points=available?points:null,attributed=attributed,apps=attributed?apps:null};
  }
  static object Request(string selected,int days){
    var entries=new List<object>();
    var profiles=new Dictionary<string,ConnectionProfile>();
    ConnectionProfile primary=NetworkInformation.GetInternetConnectionProfile(),first=null,firstOnline=null;
    var list=new List<ConnectionProfile>();
    if(primary!=null)list.Add(primary);
    foreach(var p in NetworkInformation.GetConnectionProfiles())list.Add(p);
    foreach(var p in list)try{
      if(p.NetworkAdapter==null)continue;
      string token=Token(p);
      if(profiles.ContainsKey(token))continue;
      var item=Info(p,p==primary);
      profiles.Add(token,p);entries.Add(item);
      if(first==null)first=p;
      if(firstOnline==null&&p.GetNetworkConnectivityLevel()!=NetworkConnectivityLevel.None)firstOnline=p;
    }catch{}
    ConnectionProfile current;
    if(String.IsNullOrEmpty(selected))current=firstOnline??first;
    else profiles.TryGetValue(selected,out current);
    if(current==null)return new {status=entries.Count==0?"offline":"gone",profiles=entries};
    return new {status="ok",profiles=entries,id=Token(current),details=Details(current),usage=Report(current,days)};
  }
  static int Main(string[] args){
    int days;
    if(args.Length!=1||!Int32.TryParse(args[0],out days)||(days!=1&&days!=7&&days!=30))return 1;
    Console.OutputEncoding=new UTF8Encoding(false);
    try{
      string key=Console.ReadLine();
      if(key!=null&&key.Length>4096)return 1;
      Console.WriteLine(json.Serialize(Request(key,days)));
      return 0;
    }catch{return 2;}
  }
}
