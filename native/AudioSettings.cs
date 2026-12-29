using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;

// Core Audio session controls. No audio stream is opened by Settings.
[ComImport,Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface MixManager {
  void GetAudioSessionControl();void GetSimpleAudioVolume();
  void GetSessionEnumerator(out MixList list);
}
[ComImport,Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface MixList {
  void GetCount(out int count);
  void GetSession(int i,[MarshalAs(UnmanagedType.IUnknown)]out object session);
}
[ComImport,Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface MixSession {
  void GetState(out int state);
  void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)]out string name);
  void SetDisplayName();void GetIconPath();void SetIconPath();void GetGroupingParam();void SetGroupingParam();
  void RegisterAudioSessionNotification();void UnregisterAudioSessionNotification();
  void GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)]out string id);
  void GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)]out string instance);
  void GetProcessId(out uint pid);
  [PreserveSig] int IsSystemSoundsSession();
}
[ComImport,Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface MixLevel {
  void SetMasterVolume(float level,ref Guid context);
  void GetMasterVolume(out float level);
  void SetMute(bool mute,ref Guid context);
  void GetMute(out bool mute);
}
partial class MediaPanel {
  static readonly Dictionary<string,string> microphones=new Dictionary<string,string>();
  static readonly Dictionary<string,string> mixer=new Dictionary<string,string>();
  static string AppName(MixSession session,uint pid){
    if(session.IsSystemSoundsSession()==0)return "Системные звуки";
    if(pid!=0)try{using(var p=Process.GetProcessById((int)pid))return Limit(p.ProcessName);}catch{}
    string title;
    session.GetDisplayName(out title);
    return String.IsNullOrWhiteSpace(title)||title.StartsWith("@")?"Приложение":Limit(title);
  }
  static object Mixer(string action,string token,int value,ref bool accepted){
    Device endpoint;
    audio.GetDefaultAudioEndpoint(0,1,out endpoint);
    string device;endpoint.GetId(out device);
    object instance;
    var iid=typeof(MixManager).GUID;
    endpoint.Activate(ref iid,23,IntPtr.Zero,out instance);
    MixList sessions;
    ((MixManager)instance).GetSessionEnumerator(out sessions);
    int count;sessions.GetCount(out count);
    var live=new HashSet<string>();
    var list=new List<object>();
    for(int i=0;i<count;i++)try{
      object item;sessions.GetSession(i,out item);
      var session=(MixSession)item;
      int state;session.GetState(out state);if(state==2)continue;
      string id;session.GetSessionInstanceIdentifier(out id);
      if(String.IsNullOrEmpty(id))continue;
      string identity=device+"|"+id;
      if(!live.Add(identity))continue;
      string key;
      if(!mixer.TryGetValue(identity,out key))mixer[identity]=key=Token();
      uint pid;session.GetProcessId(out pid);
      string name=AppName(session,pid);
      var volume=(MixLevel)item;
      Guid context=Guid.Empty;
      bool silent;float scalar;
      if(key==token&&action=="app-level"&&value>=0&&value<=100){
        volume.SetMasterVolume(value/100f,ref context);
      }
      if(key==token&&action=="app-mute"&&(value==0||value==1))volume.SetMute(value==1,ref context);
      volume.GetMasterVolume(out scalar);volume.GetMute(out silent);
      int percent=(int)Math.Round(scalar*100);
      if(key==token&&action=="app-level")accepted=Math.Abs(percent-value)<=1;
      if(key==token&&action=="app-mute")accepted=silent==(value==1);
      list.Add(new{token=key,name,volume=percent,mute=silent,playing=state==1,system=session.IsSystemSoundsSession()==0});
    }catch{}
    foreach(string k in mixer.Keys.Where(k=>!live.Contains(k)).ToList())mixer.Remove(k);
    return list;
  }
  static object AudioRequest(string line){
    var parts=line.Split(' ');
    string action=parts[0],token=parts.Length>=2?parts[1]:null;
    int value=-1;
    if(parts.Length>3||parts.Length==3&&!Int32.TryParse(parts[2],out value))return new{accepted=false};
    object outputs=null,inputs=null,apps=null;
    bool accepted=action=="read";
    try{outputs=Outputs(action,token,ref accepted,0,value);}catch{devices.Clear();}
    try{inputs=Outputs(action,token,ref accepted,1,value);}catch{microphones.Clear();}
    try{apps=Mixer(action,token,value,ref accepted);}catch{mixer.Clear();}
    if(outputs==null&&inputs==null)audio=null;
    return new{accepted,outputs,inputs,apps,canSwitch=policy!=null};
  }
}
