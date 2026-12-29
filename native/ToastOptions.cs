using System;
using System.Linq;
using Microsoft.Win32;
using System.Text;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Only existing notification senders, in the current user profile. Never touch
// message contents, policies, service state or another user's preferences.
static class ToastOptions {
  const string basePath=@"Software\Microsoft\Windows\CurrentVersion\";
  const string senders=basePath+@"Notifications\Settings", global=basePath+"PushNotifications";
  const string policy=@"Software\Policies\Microsoft\Windows\CurrentVersion\PushNotifications";
  static readonly int[] lengths={5,7,15,30,60,300};
  [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
  static extern bool GetDuration(uint key,uint param,out uint seconds,uint flags);
  [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
  static extern bool SetDuration(uint key,uint param,IntPtr seconds,uint flags);
  static int Seconds(){
    uint n;
    return GetDuration(0x2016,0,out n,0)&&n>0&&n<86400?(int)n:0;
  }
  static bool Managed(){
    foreach(var hive in new[]{Registry.CurrentUser,Registry.LocalMachine})
      using(var key=hive.OpenSubKey(policy))
        if(key!=null&&key.GetValue("NoToastApplicationNotification")!=null)return true;
    return false;
  }
  static int Flag(RegistryKey key,string field){
    if(key==null)return -1;
    var value=key.GetValue(field,null,RegistryValueOptions.DoNotExpandEnvironmentNames);
    if(value==null)return 1;
    return value is int&&((int)value==0||(int)value==1)?(int)value:-1;
  }
  static long Stamp(RegistryKey key){
    var value=key.GetValue("LastNotificationAddedTime");
    if(!(value is long))return 0;
    try{return new DateTimeOffset(DateTime.FromFileTimeUtc((long)value)).ToUnixTimeMilliseconds();}
    catch{return 0;}
  }
  static string Label(string id){
    foreach(var hive in new[]{Registry.CurrentUser,Registry.LocalMachine}){
      try{
        using(var app=hive.OpenSubKey(@"Software\Classes\AppUserModelId\"+id)){
          if(app==null)continue;
          var name=app.GetValue("DisplayName",null,RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
          if(!String.IsNullOrWhiteSpace(name)&&name.Length<=100&&!name.StartsWith("@")&&!name.Contains(@"\")&&!name.Contains("/"))return name;
        }
      }catch{}
    }
    return null;
  }
  static string Tray(string id,out string png){
    png=null;
    const string prefix="NotifyIconGeneratedAumid_";
    ulong number;
    if(!id.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)||!ulong.TryParse(id.Substring(prefix.Length),out number))return null;
    try{
      using(var tray=Registry.CurrentUser.OpenSubKey(@"Control Panel\NotifyIconSettings\"+number)){
        if(tray==null)return null;
        // Do not display tooltip text: it may include account names or user content.
        var exe=tray.GetValue("ExecutablePath",null,RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
        if(String.IsNullOrEmpty(exe))return null;
        var name=System.IO.Path.GetFileNameWithoutExtension(exe);
        var picture=tray.GetValue("IconSnapshot") as byte[];
        if(picture!=null&&picture.Length>=24&&picture.Length<=32768&&
           picture.Take(8).SequenceEqual(new byte[]{137,80,78,71,13,10,26,10})&&
           picture[16]==0&&picture[17]==0&&picture[18]==0&&picture[20]==0&&picture[21]==0&&picture[22]==0)
          png=Convert.ToBase64String(picture);
        return name;
      }
    }catch{return null;}
  }
  static bool Sender(string id){
    return !String.IsNullOrEmpty(id)&&id.Length<=255&&!id.Contains(@"\")&&id!="."&&id!="..";
  }
  static object Read(){
    using(var root=Registry.CurrentUser.OpenSubKey(senders))
    using(var key=Registry.CurrentUser.OpenSubKey(global)){
      if(root==null)throw new Exception("unsupported");
      var items=new System.Collections.Generic.List<object>();
      foreach(string id in root.GetSubKeyNames().Where(Sender)){
        try{
          using(var app=root.OpenSubKey(id)){
            if(app==null)continue;
            string png;
            var name=Tray(id,out png);
            items.Add(new{id,label=name??Label(id),png,time=Stamp(app),enabled=Flag(app,"Enabled"),banner=Flag(app,"ShowBanner")});
          }
        }catch{}
      }
      return new{status="ok",seconds=Seconds(),managed=Managed(),enabled=Flag(key,"ToastEnabled"),items};
    }
  }
  static void Change(RegistryKey key,string field,int before,int after){
    if(key==null||before<0||before>1||after!=1-before||Flag(key,field)!=before)throw new Exception("stale");
    key.SetValue(field,after,RegistryValueKind.DWord);
    if(Flag(key,field)!=after)throw new Exception("save");
  }
  static void Edit(string[] p){
    if(p.Length!=4)throw new Exception("invalid");
    int before=int.Parse(p[2]),after=int.Parse(p[3]);
    if(p[0]=="seconds"&&p[1]=="-"){
      if(before==0||Seconds()!=before)throw new Exception("stale");
      if(!lengths.Contains(after)||!SetDuration(0x2017,0,new IntPtr(after),3)||Seconds()!=after)throw new Exception("save");
      return;
    }
    if(Managed())throw new Exception("managed");
    EditFlags(p,before,after,Registry.CurrentUser,global,senders);
  }
  internal static void EditFlags(string[] p,int before,int after,RegistryKey profile,string globalPath,string sendersPath){
    if(p[0]=="enabled"&&p[1]=="-"){
      using(var key=profile.OpenSubKey(globalPath,true))Change(key,"ToastEnabled",before,after);
      return;
    }
    if(p[0]!="enabled"&&p[0]!="banner")throw new Exception("invalid");
    var id=Encoding.UTF8.GetString(Convert.FromBase64String(p[1]));
    if(!Sender(id))throw new Exception("invalid");
    using(var key=profile.OpenSubKey(globalPath))if(Flag(key,"ToastEnabled")!=1)throw new Exception("stale");
    using(var root=profile.OpenSubKey(sendersPath,true)){
      if(root==null||!root.GetSubKeyNames().Contains(id,StringComparer.Ordinal))throw new Exception("stale");
      using(var key=root.OpenSubKey(id,true)){
        if(p[0]=="banner"&&Flag(key,"Enabled")!=1)throw new Exception("stale");
        Change(key,p[0]=="banner"?"ShowBanner":"Enabled",before,after);
      }
    }
  }
  static void Main(string[] args){
    Console.OutputEncoding=new UTF8Encoding(false);
    try{
      if(args.Length==2&&args[0]=="change")Edit(args[1].Split(':'));
      else if(args.Length<1||args[0]!="read")throw new Exception("invalid");
      Console.WriteLine(new JavaScriptSerializer().Serialize(Read()));
    }catch(Exception e){
      var known=new[]{"unsupported","stale","invalid","managed","save"};
      Console.WriteLine(new JavaScriptSerializer().Serialize(new{status=known.Contains(e.Message)?e.Message:"error"}));
    }
  }
}
