using System;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Management;
using System.Globalization;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class Devices {}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Enumerator {
  void EnumAudioEndpoints(int f,int state,out DeviceList devices);
  void GetDefaultAudioEndpoint(int flow,int role,out Device device);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Device {
  void Activate(ref Guid id,int context,IntPtr args,[MarshalAs(UnmanagedType.IUnknown)] out object result);
  void OpenPropertyStore(uint access,out DeviceProps properties);
  void GetId([MarshalAs(UnmanagedType.LPWStr)]out string id);
}
[ComImport,Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DeviceList {
  void GetCount(out uint count);
  void Item(uint index,out Device device);
}
[StructLayout(LayoutKind.Sequential,Pack=4)]
struct PropertyKey { public Guid format;public int id; }
[StructLayout(LayoutKind.Explicit,Size=24)]
struct PropertyValue {
  [FieldOffset(0)] public ushort type;
  [FieldOffset(8)] public IntPtr ptr;
  [FieldOffset(8)] public uint number;
}
[ComImport,Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface DeviceProps {
  void GetCount(out uint n);
  void GetAt(uint index,out PropertyKey key);
  void GetValue(ref PropertyKey key,out PropertyValue value);
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Volume {
  void RegisterControlChangeNotify(IntPtr p);
  void UnregisterControlChangeNotify(IntPtr p);
  void GetChannelCount(out uint n);
  void SetMasterVolumeLevel(float level,ref Guid id);
  void SetMasterVolumeLevelScalar(float level,ref Guid id);
  void GetMasterVolumeLevel(out float level);
  void GetMasterVolumeLevelScalar(out float level);
  void SetChannelVolumeLevel(uint n,float level,ref Guid id);
  void SetChannelVolumeLevelScalar(uint n,float level,ref Guid id);
  void GetChannelVolumeLevel(uint n,out float level);
  void GetChannelVolumeLevelScalar(uint n,out float level);
  void SetMute(bool mute,ref Guid id);
  void GetMute(out bool mute);
}
class Controls {
  [DllImport("user32.dll")] static extern void keybd_event(byte key,byte scan,uint flags,UIntPtr data);
  static int Main(string[] args) {
    string key=args[0];
    if(key=="notifications") {
      keybd_event(0x5B,0,0,UIntPtr.Zero);
      keybd_event(0x4E,0,0,UIntPtr.Zero);
      keybd_event(0x4E,0,2,UIntPtr.Zero);
      keybd_event(0x5B,0,2,UIntPtr.Zero);
      return 0;
    }
    int val=args.Length>1?int.Parse(args[1],CultureInfo.InvariantCulture):0;
    if(val<0 || val>100) return 1;
    int? volume=null,brightness=null;
    bool? mute=null;
    try {
      Device endpoint;
      ((Enumerator)new Devices()).GetDefaultAudioEndpoint(0,1,out endpoint);
      Guid iid=typeof(Volume).GUID, context=Guid.Empty;
      object com;
      endpoint.Activate(ref iid,23,IntPtr.Zero,out com);
      Volume v=(Volume)com;
      if(key=="volume"){
        v.SetMasterVolumeLevelScalar(val/100f,ref context);
        if(val>0) v.SetMute(false,ref context);
      }
      if(key=="mute") v.SetMute(val!=0,ref context);
      float current; bool silent;
      v.GetMasterVolumeLevelScalar(out current); v.GetMute(out silent);
      volume=(int)Math.Round(100*current);
      mute=silent;
    } catch {if(key=="volume"||key=="mute") return 2;}
    try {
      if(key=="brightness"){
        using(var q=new ManagementObjectSearcher(@"root\wmi","SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=True"))
          foreach(ManagementObject item in q.Get())
            item.InvokeMethod("WmiSetBrightness",new object[]{(uint)0,(byte)Math.Max(1,val)});
      }
      using(var q=new ManagementObjectSearcher(@"root\wmi","SELECT * FROM WmiMonitorBrightness WHERE Active=True"))
        foreach(ManagementObject item in q.Get()) brightness=Convert.ToInt32(item["CurrentBrightness"]);
    } catch {if(key=="brightness") return 3;}
    Console.Write(new JavaScriptSerializer().Serialize(new {volume=volume,brightness=brightness,mute=mute}));
    return 0;
  }
}