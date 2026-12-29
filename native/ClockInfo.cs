using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Web.Script.Serialization;
using Microsoft.Win32;

static class ClockInfo {
  static object Read(string subkey,string name){
    try{return Registry.GetValue(@"HKEY_LOCAL_MACHINE\"+subkey,name,null);}catch{return null;}
  }
  const string Services=@"SYSTEM\CurrentControlSet\Services\";
  static bool? Automatic(){
    var mode=Read(@"SOFTWARE\Policies\Microsoft\W32Time\Parameters","Type") as string ??
      Read(Services+@"W32Time\Parameters","Type") as string;
    var start=Read(Services+"W32Time","Start") as int?;
    if(start==4||String.Equals(mode,"NoSync",StringComparison.OrdinalIgnoreCase))return false;
    if(start!=null&&mode!=null&&new[]{"NTP","NT5DS","AllSync"}.Contains(mode,StringComparer.OrdinalIgnoreCase))return true;
    return null;
  }
  static bool? AutoZone(){
    var start=Read(Services+"tzautoupdate","Start") as int?;
    return start==4?false:start==3||start==2?true:(bool?)null;
  }
  public static void Main(){
    var now=DateTime.UtcNow;
    var zone=TimeZoneInfo.Local;
    var zones=TimeZoneInfo.GetSystemTimeZones().Select(z=>new {
      id=z.Id,label=z.DisplayName,minutes=(int)z.GetUtcOffset(now).TotalMinutes
    }).ToArray();
    var result=new {autoTime=Automatic(),autoZone=AutoZone(),current=zone.Id,minutes=(int)zone.GetUtcOffset(now).TotalMinutes,
      dst=zone.IsDaylightSavingTime(now),zones=zones};
    Console.OutputEncoding=new UTF8Encoding(false);
    Console.Write(new JavaScriptSerializer().Serialize(result));
  }
}
