using System;
using System.Text;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

static partial class Displays {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Device {
    public int size;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string name;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string description;
    public int state;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string id;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string key;
  }
  [StructLayout(LayoutKind.Explicit,Size=220)]
  struct Mode {
    [FieldOffset(68)] public ushort size;
    [FieldOffset(72)] public int fields;
    [FieldOffset(76)] public int x;
    [FieldOffset(80)] public int y;
    [FieldOffset(84)] public int rotation;
    [FieldOffset(168)] public int bits;
    [FieldOffset(172)] public int w;
    [FieldOffset(176)] public int h;
    [FieldOffset(180)] public int flags;
    [FieldOffset(184)] public int hz;
    public int[] Tuple(){return new[]{w,h,hz};}
    public string State(){return string.Join(",",w,h,hz,x,y,rotation);}
  }
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool EnumDisplayDevices(string name,int index,ref Device device,int flags);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool EnumDisplaySettingsEx(string name,int index,ref Mode mode,int flags);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string name,ref Mode mode,IntPtr hwnd,int flags,IntPtr param);
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(int flags,out int paths,out int modes);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(int flags,ref int paths,[Out] byte[] targets,ref int modes,[Out] byte[] settings,IntPtr topology);
  [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo([In,Out] byte[] header);
  [DllImport("user32.dll")] static extern int SetDisplayConfig(int pathCount,[In] byte[] paths,int modeCount,[In] byte[] modes,int flags);
  const int Supplied=0x20,Validate=0x40,Apply=0x80,Persist=0x200,AllowChanges=0x400;
  const int PathSize=72,ModeSize=64;
  // Legacy DISPLAYCONFIG paths: source and target keys are LUID + id.
  // Keep the exact mode tables so a declined preview restores position,
  // orientation and timing, including temporary user settings.
  sealed class Config {
    public int n,m;
    public byte[] paths,modes;
    public static Config Capture(int query){
      for(int i=0;i<3;i++){
        var c=new Config();
        if(GetDisplayConfigBufferSizes(query,out c.n,out c.m)!=0||c.n<1||c.n>8192||c.m<0||c.m>32768)break;
        c.paths=new byte[c.n*PathSize];c.modes=new byte[c.m*ModeSize];
        int result=QueryDisplayConfig(query,ref c.n,c.paths,ref c.m,c.modes,IntPtr.Zero);
        if(result==0)return c;
        if(result!=122)break;
      }
      throw new Exception("topology");
    }
    public bool Set(int command){return SetDisplayConfig(n,paths,m,modes,command|Supplied)==0;}
    public string Key(int i,int offset){return Convert.ToBase64String(paths,i*PathSize+offset,12);}
    public IEnumerable<int> Choices(string target){
      return Enumerable.Range(0,n).Where(i=>BitConverter.ToInt32(paths,i*PathSize+60)!=0&&Key(i,20)==target);
    }
    public string Physical(){
      // Drivers can recycle target ids after unplug. Compare device paths as well.
      return string.Join("|",Enumerable.Range(0,n).Select(i=>Key(i,20)+Text(Info(paths,i*PathSize+20,2,420),164,256)).OrderBy(x=>x));
    }
    public Config Pair(int first,int second){
      var c=new Config{paths=new byte[2*PathSize],n=2};
      for(int i=0;i<2;i++){
        int j=i*PathSize;
        Buffer.BlockCopy(paths,(i==0?first:second)*PathSize,c.paths,j,PathSize);
        // Request best compatible modes for these paths. Never add an
        // inactive monitor or change the target order.
        BitConverter.GetBytes(-1).CopyTo(c.paths,j+12);
        BitConverter.GetBytes(-1).CopyTo(c.paths,j+32);
        BitConverter.GetBytes(1).CopyTo(c.paths,j+68);
      }
      return c;
    }
    public Config Plan(bool mirror,Config available,Func<Config,bool> valid){
      if(n!=2||Key(0,20)==Key(1,20))throw new Exception("targets");
      if((Key(0,0)==Key(1,0))==mirror)throw new Exception("unchanged");
      foreach(int left in available.Choices(Key(0,20))){
        foreach(int right in available.Choices(Key(1,20))){
          if((available.Key(left,0)==available.Key(right,0))!=mirror)continue;
          var candidate=available.Pair(left,right);
          if(valid(candidate))return candidate;
        }
      }
      throw new Exception("mode");
    }
  }
  static bool Confirm(){
    var answer=Task.Factory.StartNew(()=>Console.ReadLine());
    Send(new{preview=true});
    return answer.Wait(15000)&&answer.Result=="keep";
  }
  static void Topology(string tag,bool mirror,bool test){
    var original=Config.Capture(2);
    if(original.n!=2)throw new Exception("targets");
    var identity=original.Physical();
    if(!original.Set(Validate))throw new Exception("restoreCheck");
    var plan=original.Plan(mirror,Config.Capture(1),candidate=>candidate.Set(Validate|AllowChanges));
    if(Tag(Read(false),true)!=tag||Config.Capture(2).Physical()!=identity)throw new Exception("stale");
    if(test){Send(new{ok=true});return;}
    string previewTag=null;
    bool kept=Preview(
      ()=>plan.Set(Apply|AllowChanges),
      ()=>{
        var current=Config.Capture(2);
        if(current.Physical()!=identity)throw new Exception("stale");
        if((current.Key(0,0)==current.Key(1,0))!=mirror)throw new Exception("mode");
        var screens=Read(false);
        if(screens.Count!=(mirror?1:2))throw new Exception("mode");
        previewTag=Tag(screens,true);
        return Confirm();
      },
      ()=>{
        var current=Config.Capture(2);
        return current.Physical()==identity&&Tag(Read(false),true)==previewTag&&current.Set(Apply|Persist);
      },
      ()=>{
        // Do not overwrite a hotplug or a separate change made outside this dialog.
        if(Config.Capture(2).Physical()!=identity)throw new Exception("stale");
        string now=Tag(Read(false),true);
        if(now==tag)return;
        if(previewTag!=null&&now!=previewTag)throw new Exception("stale");
        if(!original.Set(Apply)||Tag(Read(false),true)!=tag)throw new Exception("restore");
      });
    Send(new{kept});
  }
  class Screen {
    public string device,label,identity;
    public byte[] source;
    public bool primary,builtin;
    public int count;
    public Mode current;
    public List<int[]> modes=new List<int[]>();
  }
  static byte[] Info(byte[] paths,int offset,int type,int size){
    byte[] data=new byte[size];
    BitConverter.GetBytes(type).CopyTo(data,0);
    BitConverter.GetBytes(size).CopyTo(data,4);
    Buffer.BlockCopy(paths,offset,data,8,12);
    if(DisplayConfigGetDeviceInfo(data)!=0)throw new Exception("topology");
    return data;
  }
  static string Text(byte[] b,int start,int bytes){return Encoding.Unicode.GetString(b,start,bytes).TrimEnd('\0').Split('\0')[0].Trim();}
  static List<Screen> Read(bool list){
    int n,m;
    if(GetDisplayConfigBufferSizes(2,out n,out m)!=0||n<1||n>256||m<1||m>2048)throw new Exception("topology");
    byte[] paths=new byte[72*n];
    if(QueryDisplayConfig(2,ref n,paths,ref m,new byte[64*m],IntPtr.Zero)!=0)throw new Exception("topology");
    var screens=new List<Screen>();
    for(int i=0;i<n;i++){
      var source=Text(Info(paths,i*72,1,84),20,64);
      var target=Info(paths,i*72+20,2,420);
      var s=screens.Find(d=>d.device==source);
      if(s==null){s=new Screen{device=source,source=paths.Skip(i*72).Take(12).ToArray()};screens.Add(s);}
      s.count++;
      s.identity+=Convert.ToBase64String(target,8,12)+Text(target,164,256);
      int tech=BitConverter.ToInt32(target,24);
      bool panel=tech==6||tech==11||tech==int.MinValue;
      s.builtin|=panel;
      string name=Text(target,36,128);
      if(name.Length==0)name=panel?"Встроенный экран":"Монитор";
      s.label=(s.label==null?"":s.label+" + ")+name;
    }
    for(int i=0;i<256;i++){
      var d=new Device{size=Marshal.SizeOf(typeof(Device))};
      if(!EnumDisplayDevices(null,i,ref d,0))break;
      var s=screens.Find(a=>a.device==d.name);
      if(s==null||(d.state&9)!=1)continue;
      s.primary=(d.state&4)!=0;
      s.current=new Mode{size=220};
      if(!EnumDisplaySettingsEx(s.device,-1,ref s.current,0))throw new Exception("topology");
      s.modes.Add(s.current.Tuple());
      if(!list)continue;
      for(int j=0;j<8192;j++){
        var mode=new Mode{size=220};
        if(!EnumDisplaySettingsEx(s.device,j,ref mode,0))break;
        if(mode.w<320||mode.h<240||mode.bits!=s.current.bits||mode.hz<2||(mode.flags&2)!=0)continue;
        // EnumDisplaySettingsEx without EDS_ROTATEDMODE enumerates the current orientation.
        var tuple=mode.Tuple();
        if(!s.modes.Any(a=>a.SequenceEqual(tuple)))s.modes.Add(tuple);
      }
    }
    if(!screens.Any(a=>a.primary)||screens.Any(a=>a.current.w<1))throw new Exception("topology");
    return screens.OrderByDescending(d=>d.primary).ThenBy(d=>d.device).ToList();
  }
  static string Tag(IEnumerable<Screen> screens,bool includeMode){
    string values=string.Join("|",screens.Select(s=>s.device+s.identity+(includeMode?s.current.State():"")));
    using(var hash=System.Security.Cryptography.SHA256.Create())return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(values))).Replace("-","");
  }
  static void Send(object value){Console.WriteLine(new JavaScriptSerializer().Serialize(value));Console.Out.Flush();}
  static int Set(string device,Mode mode,int flags){return ChangeDisplaySettingsEx(device,ref mode,IntPtr.Zero,flags,IntPtr.Zero);}
  static bool Preview(Func<bool> start,Func<bool> confirm,Func<bool> commit,Action revert){
    if(!start())throw new Exception("apply");
    bool saved=false;
    try{
      if(confirm()){
        if(!commit())throw new Exception("save");
        saved=true;
      }
      return saved;
    }finally{if(!saved)revert();}
  }
  static void TestPaths(){
    var paths=new Config{n=4,paths=new byte[4*PathSize]};
    for(int i=0;i<4;i++){
      BitConverter.GetBytes(i/2).CopyTo(paths.paths,i*PathSize+8);
      BitConverter.GetBytes(10+i%2).CopyTo(paths.paths,i*PathSize+28);
      BitConverter.GetBytes(1).CopyTo(paths.paths,i*PathSize+60);
    }
    var mirror=paths.Pair(0,1);
    var extend=mirror.Plan(false,paths,c=>c.Key(0,0)==paths.Key(2,0));
    if(extend.Key(0,0)==extend.Key(1,0)||extend.Key(1,20)!=paths.Key(1,20))throw new Exception("paths");
    var cloned=extend.Plan(true,paths,c=>true);
    if(cloned.Key(0,0)!=cloned.Key(1,0)||cloned.Key(0,20)!=paths.Key(0,20))throw new Exception("paths");
    for(int i=0;i<2;i++){
      int j=i*PathSize;
      if(BitConverter.ToInt32(cloned.paths,j+12)!=-1||BitConverter.ToInt32(cloned.paths,j+32)!=-1||
         BitConverter.ToInt32(cloned.paths,j+68)!=1)throw new Exception("paths");
    }
    try{mirror.Plan(false,paths,c=>false);throw new Exception("unsupported");}
    catch(Exception e){if(e.Message!="mode")throw;}
    paths.paths[60]=0;paths.paths[PathSize*2+60]=0;
    try{extend.Plan(true,paths,c=>true);throw new Exception("unplugged");}
    catch(Exception e){if(e.Message!="mode")throw;}
  }
  static void Run(string[] args){
    if(args.Length==1&&args[0]=="--self-test"){
      TestPaths();TestZoom();
      foreach(string option in new[]{"keep","timeout","closed","refuse","failed"}){
        int restored=0;
        bool saved=false;
        try{saved=Preview(()=>true,()=>{if(option=="closed")throw new Exception("closed");return option=="keep"||option=="failed";},()=>option=="keep",()=>restored++);}
        catch(Exception e){if(e.Message!="closed"&&e.Message!="save")throw;}
        if(saved!=(option=="keep")||restored!=(saved?0:1))throw new Exception("test");
      }
      Send(new{ok=true});return;
    }
    var all=Read(true);
    var tag=Tag(all,true);
    if(args.Length==1&&args[0]=="--read"){
      Send(new{tag,items=all.Select(s=>new{s.label,s.builtin,s.primary,s.count,scale=ReadZoom(s),s.modes,s.current.w,s.current.h,s.current.hz,s.current.x,s.current.y,s.current.rotation}).ToArray()});return;
    }
    if(args.Length==6&&(args[0]=="--preview"||args[0]=="--test")&&args[2]=="scale"){
      if(args[1]!=tag)throw new Exception("stale");
      int index=int.Parse(args[3]);
      if(index<0||index>=all.Count)throw new Exception("stale");
      ZoomTrial(all[index],int.Parse(args[4]),int.Parse(args[5]),args[0]=="--test");return;
    }
    if(args.Length==3&&(args[0]=="--preview"||args[0]=="--test")&&(args[2]=="mirror"||args[2]=="extend")){
      if(args[1]!=tag)throw new Exception("stale");
      Topology(tag,args[2]=="mirror",args[0]=="--test");return;
    }
    if(args.Length!=8||!(args[0]=="--test"||args[0]=="--preview")||args[1]!=tag)throw new Exception("stale");
    int[] a=args.Skip(2).Select(int.Parse).ToArray();
    var screen=all[a[0]];
    if(!screen.modes.Any(t=>t.SequenceEqual(a.Skip(1).Take(3)))||a[4]<0||a[4]>3||a[5]<0||a[5]>4)throw new Exception("mode");
    Mode old=screen.current,next=old;
    bool swap=((old.rotation^a[4])&1)!=0;
    next.w=swap?a[2]:a[1];next.h=swap?a[1]:a[2];next.hz=a[3];next.rotation=a[4];
    next.fields=0x180000;
    if(next.rotation!=old.rotation)next.fields|=0x80;
    if(next.hz>1)next.fields|=0x400000;
    int side=a[5];
    if(side>0&&(screen.primary||all.Count!=2))throw new Exception("mode");
    if(!screen.primary&&all.Count==2){
      Mode main=all[0].current;
      if(side!=0){
        next.x=side==1?-next.w:side==2?main.w:0;
        next.y=side==3?-next.h:side==4?main.h:0;
      }else{
        if(old.x==-old.w)next.x=-next.w;
        if(old.y==-old.h)next.y=-next.h;
      }
      if(next.x!=old.x||next.y!=old.y)next.fields|=0x20;
    }
    old.fields=next.fields;
    if(Set(screen.device,next,2)!=0)throw new Exception("mode");
    if(args[0]=="--test"){Send(new{ok=true});return;}
    if(next.State()==old.State())throw new Exception("unchanged");
    var id=Tag(all,false);
    bool kept=Preview(
      ()=>Set(screen.device,next,0)==0,
      Confirm,
      ()=>{
        var now=Read(false);
        return Tag(now,false)==id&&now[a[0]].current.State()==next.State()&&Set(screen.device,next,1)==0;
      },
      ()=>{
        // Never write to a different monitor if a cable was unplugged during the countdown.
        var live=Read(false).Find(s=>s.device==screen.device&&s.identity==screen.identity);
        if(live!=null&&live.current.State()!=old.State()&&Set(screen.device,old,0)!=0)throw new Exception("restore");
      });
    Send(new{kept});
  }
  static void Main(string[] args){
    Console.OutputEncoding=new UTF8Encoding(false);
    try{Run(args);}catch(Exception e){Send(new{error=e.Message.Length>18?"driver":e.Message});}
  }
}
