using System;
using System.Text;
using System.Net.NetworkInformation;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Security.Cryptography;
using System.Threading;

static class VpnPanel {
  [StructLayout(LayoutKind.Sequential,Pack=4,CharSet=CharSet.Unicode)]
  struct Entry {
    public int size;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=257)] public string name;
    public uint flags;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=261)] public string book;
  }
  [StructLayout(LayoutKind.Sequential,Pack=4,CharSet=CharSet.Unicode)]
  struct Connection {
    public int size;public IntPtr handle;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=257)] public string name;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=17)] public string type;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=129)] public string device;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string book;
    public uint sub;public Guid entry;public uint flags;
    public long luid;public Guid correlation;
  }
  [StructLayout(LayoutKind.Sequential,Pack=4)]
  struct Dialog {
    public int size;public IntPtr owner;
    public uint flags,x,y,sub,error;
    public IntPtr extra,extra2;
  }
  [DllImport("rasapi32.dll",CharSet=CharSet.Unicode)]static extern int RasEnumEntries(string unused,string file,[In,Out] Entry[] items,ref int bytes,out int count);
  [DllImport("rasapi32.dll",CharSet=CharSet.Unicode)]static extern int RasEnumConnections([In,Out] Connection[] items,ref int bytes,out int count);
  [DllImport("rasapi32.dll",CharSet=CharSet.Unicode)]static extern int RasHangUp(IntPtr handle);
  [DllImport("rasdlg.dll",CharSet=CharSet.Unicode)]static extern bool RasDialDlg(string file,string name,string phone,ref Dialog info);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern int GetPrivateProfileInt(string section,string field,int fallback,string path);
  static bool IsVpn(Entry e){
    if(String.IsNullOrWhiteSpace(e.name)||String.IsNullOrEmpty(e.book))return false;
    if(GetPrivateProfileInt(e.name,"Type",0,e.book)==2)return true;
    // Newer phonebooks can use UTF-8 without a BOM. The profile API assumes ANSI.
    try{
      bool match=false;
      foreach(string line in System.IO.File.ReadLines(e.book,Encoding.UTF8)){
        if(line.StartsWith("["))match=String.Equals(line.Trim(),"["+e.name+"]",StringComparison.OrdinalIgnoreCase);
        if(match&&line.StartsWith("Type=",StringComparison.OrdinalIgnoreCase))return line.Substring(5).Trim()=="2";
      }
    }catch{}
    return false;
  }
  static Entry[] Entries(){
    int size=Marshal.SizeOf(typeof(Entry)),bytes=16*size,n;
    for(int retry=0;retry<3&&bytes<=2048*size;retry++){
      var list=new Entry[Math.Max(1,bytes/size)];
      list[0].size=size;bytes=list.Length*size;
      int rc=RasEnumEntries(null,null,list,ref bytes,out n);
      if(rc==0)return list.Take(n).Where(IsVpn).ToArray();
      if(rc!=603)throw new Exception("entries "+rc);
    }
    throw new Exception("entries");
  }
  static Connection[] Active(){
    int size=Marshal.SizeOf(typeof(Connection)),bytes=8*size,n;
    for(int retry=0;retry<3&&bytes<=2048*size;retry++){
      var list=new Connection[Math.Max(bytes/size,1)];
      list[0].size=size;bytes=list.Length*size;
      int rc=RasEnumConnections(list,ref bytes,out n);
      if(rc==0)return list.Take(n).Where(c=>String.Equals(c.type,"vpn",StringComparison.OrdinalIgnoreCase)).ToArray();
      if(rc!=603)throw new Exception("connections "+rc);
    }
    throw new Exception("connections");
  }
  static string Token(Entry e,Connection c){
    string text=e.book+"\0"+e.name+"\0"+c.correlation.ToString()+"\0"+c.handle.ToString();
    using(var hash=SHA256.Create())return BitConverter.ToString(hash.ComputeHash(Encoding.Unicode.GetBytes(text))).Replace("-","");
  }
  static Connection Find(Entry e,Connection[] active){
    return active.FirstOrDefault(c=>String.Equals(e.name,c.name,StringComparison.OrdinalIgnoreCase)
      &&String.Equals(e.book,c.book,StringComparison.OrdinalIgnoreCase));
  }
  static string[] Tunnels(){
    return NetworkInterface.GetAllNetworkInterfaces().Where(n=>{
      if(n.OperationalStatus!=OperationalStatus.Up)return false;
      string kind=(n.Description+" "+n.Name).ToLowerInvariant();
      if(!kind.Contains("sing-tun")&&!kind.Contains("singbox_tun")&&!kind.Contains("wireguard tunnel")&&!kind.Contains("openvpn data channel offload")&&!kind.Contains("amneziavpn"))return false;
      return n.GetIPProperties().UnicastAddresses.Count>0;
    }).Select(n=>n.Name).ToArray();
  }
  static object Run(string[] args){
    if(args.Length==0)throw new Exception("args");
    string action=args[0];
    var active=Active();
    var tunnels=Tunnels();
    if(action=="status")return new{on=active.Length>0||tunnels.Length>0};
    var profiles=Entries();
    string status="ok";
    if(action!="read"){
      if(args.Length!=2||!(action=="connect"||action=="disconnect"))throw new Exception("command");
      var chosen=profiles.Where(e=>Token(e,Find(e,active))==args[1]).ToArray();
      if(chosen.Length!=1)return new{status="stale"};
      var e1=chosen[0];var c=Find(e1,active);
      if(action=="connect"){
        if(c.handle!=IntPtr.Zero)return new{status="stale"};
        var info=new Dialog{size=Marshal.SizeOf(typeof(Dialog))};
        if(!RasDialDlg(e1.book,e1.name,null,ref info))status=info.error==0?"cancelled":"failed";
      }else{
        if(c.handle==IntPtr.Zero)return new{status="stale"};
        if(RasHangUp(c.handle)!=0)status="failed";
      }
      for(int i=0;i<15;i++){
        active=Active();
        if(status!="ok"||(Find(e1,active).handle!=IntPtr.Zero)==(action=="connect"))break;
        if(i==14)status="pending";else Thread.Sleep(120);
      }
      tunnels=Tunnels();
    }
    var rows=profiles.Select(e=>{
      var c=Find(e,active);
      return new{name=e.name,token=Token(e,c),connected=c.handle!=IntPtr.Zero,shared=(e.flags&1)!=0};
    }).ToArray();
    return new{status,rows,tunnels,on=active.Length>0||tunnels.Length>0};
  }
  [STAThread]static void Main(string[] args){
    Console.OutputEncoding=new UTF8Encoding(false);
    try{Console.WriteLine(new JavaScriptSerializer().Serialize(Run(args)));}
    catch(Exception ex){Console.Error.WriteLine(ex.Message);Console.WriteLine("{\"status\":\"unavailable\"}");}
  }
}
