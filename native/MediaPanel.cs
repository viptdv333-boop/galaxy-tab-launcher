using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using Windows.Media.Control;
using RepeatMode=Windows.Media.MediaPlaybackAutoRepeatMode;
using Windows.Foundation;
using Windows.Storage.Streams;
using Session=Windows.Media.Control.GlobalSystemMediaTransportControlsSession;
using Manager=Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;

// IPolicyConfig is optional. Read the new role back before claiming success.
// No changes to the dedicated communications role.
[ComImport,Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
class AudioPolicy {}
[ComImport,Guid("F8679F50-850A-41CF-9C72-430F290290C8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Route {
  void Format();void CurrentFormat();void ResetFormat();void SetFormat();
  void Period();void SetPeriod();void Mode();void SetMode();void Property();void SetProperty();
  void SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)]string id,int role);
}
partial class MediaPanel {
  [DllImport("ole32.dll")]static extern int PropVariantClear(ref PropertyValue value);
  static readonly Dictionary<string,string> devices=new Dictionary<string,string>();
  static readonly Dictionary<Session,string> players=new Dictionary<Session,string>();
  static Manager manager;
  static Enumerator audio;
  static Route policy;
  static readonly JavaScriptSerializer serializer=new JavaScriptSerializer();
  static string Token(){return Guid.NewGuid().ToString("N");}
  static string Name(Device device,out uint form){
    DeviceProps props;
    device.OpenPropertyStore(0,out props);
    var key=new PropertyKey{format=new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"),id=14};
    PropertyValue value;
    props.GetValue(ref key,out value);
    string name;
    try{name=value.type==31?Marshal.PtrToStringUni(value.ptr):null;}
    finally{PropVariantClear(ref value);}
    key.format=new Guid("1da5d803-d492-4edd-8c23-e0c0ffee7f0e");key.id=0;
    props.GetValue(ref key,out value);
    try{form=value.type==19?value.number:10;}
    finally{PropVariantClear(ref value);}
    return name;
  }
  static string Default(int role,int flow=0){
    try{Device endpoint;string id;audio.GetDefaultAudioEndpoint(flow,role,out endpoint);endpoint.GetId(out id);return id;}
    catch{return null;}
  }
  static bool Change(string id,int flow=0){
    if(policy==null)return false;
    var media=Default(1,flow);var console=Default(0,flow);
    if(media==id&&console==id)return true;
    try{
      policy.SetDefaultEndpoint(id,1);
      if(Default(0,flow)!=id)policy.SetDefaultEndpoint(id,0);
      for(int k=0;k<10;k++){
        if(Default(1,flow)==id&&Default(0,flow)==id)return true;
        System.Threading.Thread.Sleep(40);
      }
    }catch{}
    try{
      if(console!=null&&Default(0,flow)==id)policy.SetDefaultEndpoint(console,0);
      if(media!=null&&Default(1,flow)==id)policy.SetDefaultEndpoint(media,1);
    }catch{}
    return false;
  }
  static object Outputs(string action,string token,ref bool accepted,int flow=0,int value=0){
    var tokens=flow==0?devices:microphones;
    if(audio==null)audio=(Enumerator)new Devices();
    if(policy==null)try{policy=(Route)new AudioPolicy();}catch{}
    DeviceList endpoints;uint count;
    audio.EnumAudioEndpoints(flow,1,out endpoints);
    endpoints.GetCount(out count);
    var live=new Dictionary<string,Device>();
    for(uint i=0;i<count;i++)try{
      Device d;string id;endpoints.Item(i,out d);d.GetId(out id);live[id]=d;
    }catch{}
    foreach(string id in tokens.Keys.Where(k=>!live.ContainsKey(k)).ToList())tokens.Remove(id);
    if(action==(flow==0?"output":"input")){
      string pick=tokens.Keys.FirstOrDefault(k=>tokens[k]==token);
      if(pick!=null)accepted=Change(pick,flow);
    }
    string selected=Default(1,flow);
    var list=new List<object>();
    foreach(var row in live)try{
      string key;
      if(!tokens.TryGetValue(row.Key,out key))tokens[row.Key]=key=Token();
      uint form;var name=Name(row.Value,out form);
      int? volume=null;bool? mute=null;
      if(selected==row.Key)try{
        var iid=typeof(Volume).GUID;object instance;float level;bool silent;
        row.Value.Activate(ref iid,23,IntPtr.Zero,out instance);
        string prefix=flow==0?"speaker":"mic";
        Guid context=Guid.Empty;
        if(token==key&&action==prefix+"-level"&&value>=0&&value<=100){
          ((Volume)instance).SetMasterVolumeLevelScalar(value/100f,ref context);
          accepted=true;
        }
        if(token==key&&action==prefix+"-mute"&&(value==0||value==1)){
          ((Volume)instance).SetMute(value==1,ref context);
          accepted=true;
        }
        ((Volume)instance).GetMasterVolumeLevelScalar(out level);
        ((Volume)instance).GetMute(out silent);
        volume=(int)Math.Round(100*level);mute=silent;
        if(token==key&&action==prefix+"-mute")accepted=accepted&&silent==(value==1);
      }catch{}
      list.Add(new {token=key,name=name??"Аудиоустройство",form,selected=selected==row.Key,volume,mute});
    }catch{}
    return list;
  }
  static T Wait<T>(IAsyncOperation<T> op,int millis){
    var t=System.Diagnostics.Stopwatch.StartNew();
    while(op.Status==AsyncStatus.Started){
      if(t.ElapsedMilliseconds>millis){op.Cancel();throw new TimeoutException();}
      System.Threading.Thread.Sleep(8);
    }
    return op.GetResults();
  }
  static bool Command(Session session,string action,int ms){
    var info=session.GetPlaybackInfo();
    var c=info.Controls;
    if(action=="shuffle"&&c.IsShuffleEnabled&&info.IsShuffleActive.HasValue&&(ms==0||ms==1)){
      if(info.IsShuffleActive.Value==(ms==1))return true;
      return Wait(session.TryChangeShuffleActiveAsync(ms==1),1600);
    }
    if(action=="repeat"&&c.IsRepeatEnabled&&info.AutoRepeatMode.HasValue&&ms>=0&&ms<=2){
      var mode=ms==0?RepeatMode.None:ms==1?RepeatMode.List:RepeatMode.Track;
      if(info.AutoRepeatMode.Value==mode)return true;
      return Wait(session.TryChangeAutoRepeatModeAsync(mode),1600);
    }
    if(action=="play"&&c.IsPlayEnabled)return Wait(session.TryPlayAsync(),1600);
    if(action=="pause"&&c.IsPauseEnabled)return Wait(session.TryPauseAsync(),1600);
    if(action=="toggle"&&c.IsPlayPauseToggleEnabled)return Wait(session.TryTogglePlayPauseAsync(),1600);
    if(action=="next"&&c.IsNextEnabled)return Wait(session.TrySkipNextAsync(),1600);
    if(action=="previous"&&c.IsPreviousEnabled)return Wait(session.TrySkipPreviousAsync(),1600);
    if(action=="seek"&&c.IsPlaybackPositionEnabled){
      var tl=session.GetTimelineProperties();
      var pos=tl.StartTime+TimeSpan.FromMilliseconds(ms);
      if(ms<0||pos>tl.EndTime||pos<tl.MinSeekTime||pos>tl.MaxSeekTime)return false;
      return Wait(session.TryChangePlaybackPositionAsync(pos.Ticks),1600);
    }
    return false;
  }
  static string Limit(string text){return String.IsNullOrWhiteSpace(text)?"":text.Substring(0,Math.Min(180,text.Length));}
  static string Artwork(IRandomAccessStreamReference source){
    if(source==null)return null;
    try{
      using(var stream=Wait(source.OpenReadAsync(),320)){
        if(stream.Size==0||stream.Size>192000)return null;
        using(var reader=new DataReader(stream)){
          var size=(uint)stream.Size;
          var op=reader.LoadAsync(size);int attempts=0;
          while(op.Status==AsyncStatus.Started&&attempts++<30)System.Threading.Thread.Sleep(8);
          if(op.Status==AsyncStatus.Started){op.Cancel();return null;}
          if(op.GetResults()!=size||size<8)return null;
          var bytes=new byte[size];reader.ReadBytes(bytes);
          string type=bytes[0]==137&&bytes[1]==80?"png":bytes[0]==255&&bytes[1]==216?"jpeg":null;
          if(type!=null)return "data:image/"+type+";base64,"+Convert.ToBase64String(bytes);
        }
      }
    }catch{}
    return null;
  }
  static object Sessions(string action,string token,int value,ref bool accepted){
    if(manager==null)manager=Wait(Manager.RequestAsync(),1000);
    var main=manager.GetCurrentSession();
    var live=manager.GetSessions().OrderByDescending(s=>s==main).Take(6).ToList();
    foreach(var s in players.Keys.Where(s=>!live.Contains(s)).ToList())players.Remove(s);
    var list=new List<object>();
    foreach(Session s in live)try{
      string key;
      if(!players.TryGetValue(s,out key))players[s]=key=Token();
      if(token==key&&action!="output"&&action!="read"){
        try{accepted=Command(s,action,value);}catch{}
        if(accepted)System.Threading.Thread.Sleep(90);
      }
      var info=s.GetPlaybackInfo();var c=info.Controls;
      var playing=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
      var timeline=s.GetTimelineProperties();
      double duration=(timeline.EndTime-timeline.StartTime).TotalMilliseconds;
      double position=(timeline.Position-timeline.StartTime).TotalMilliseconds;
      double rate=info.PlaybackRate??1;
      if(playing&&timeline.LastUpdatedTime.Year>2000)position+=Math.Max(0,(DateTimeOffset.UtcNow-timeline.LastUpdatedTime).TotalMilliseconds)*rate;
      double min=Math.Max(0,(timeline.MinSeekTime-timeline.StartTime).TotalMilliseconds);
      double max=Math.Min(duration,(timeline.MaxSeekTime-timeline.StartTime).TotalMilliseconds);
      string title="",artist="",image=null;
      try{
        var meta=Wait(s.TryGetMediaPropertiesAsync(),400);
        title=Limit(meta.Title);artist=Limit(meta.Artist);if(list.Count<3)image=Artwork(meta.Thumbnail);
      }catch{}
      list.Add(new{token=key,playing,title,artist,image,rate,
        duration=Math.Max(0,duration),position=Math.Max(0,Math.Min(duration,position)),
        min,max,seek=c.IsPlaybackPositionEnabled&&max>min&&duration<=Int32.MaxValue,
        shuffle=c.IsShuffleEnabled&&info.IsShuffleActive.HasValue,shuffled=info.IsShuffleActive??false,
        repeat=c.IsRepeatEnabled&&info.AutoRepeatMode.HasValue,
        repeatMode=info.AutoRepeatMode==RepeatMode.List?1:info.AutoRepeatMode==RepeatMode.Track?2:0,
        previous=c.IsPreviousEnabled,next=c.IsNextEnabled,
        play=c.IsPlayEnabled,pause=c.IsPauseEnabled,toggle=c.IsPlayPauseToggleEnabled});
    }catch{}
    return list;
  }
  static object Request(string line){
    if(line.StartsWith("audio "))return AudioRequest(line.Substring(6));
    var parts=line.Split(' ');
    string action=parts[0],key=parts.Length>1?parts[1]:null;
    int value=0;
    if((action=="repeat"||action=="shuffle"||action=="seek")&&parts.Length!=3)return new{accepted=false};
    if(parts.Length==3&&!Int32.TryParse(parts[2],out value))return new{accepted=false};
    bool accepted=action=="read";object outputs=null,sessions=null;
    try{outputs=Outputs(action,key,ref accepted);}catch{audio=null;devices.Clear();}
    try{sessions=Sessions(action,key,value,ref accepted);}catch{manager=null;players.Clear();}
    return new{accepted,outputs,sessions,canSwitch=policy!=null};
  }
  [MTAThread]static void Main(){
    using(var input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8))
    using(var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false))){
      output.AutoFlush=true;
      string line;
      while((line=input.ReadLine())!=null){
        try{output.WriteLine(serializer.Serialize(Request(line)));}catch{output.WriteLine("{}");}
      }
    }
  }
}
