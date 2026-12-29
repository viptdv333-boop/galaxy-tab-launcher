using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

class Notifications {
  static string Limit(string text,int count){
    return String.IsNullOrEmpty(text)?"":text.Length<=count?text:text.Substring(0,count)+"…";
  }
  static object Run(string[] args){
    var listener=UserNotificationListener.Current;
    if(listener.GetAccessStatus()!=UserNotificationListenerAccessStatus.Allowed)return new {status="denied"};
    if(args.Length==2&&args[0]=="dismiss"){
      // Match the captured toast, even if Windows has recycled a numeric id.
      var removed=new List<uint>();
      foreach(var token in args[1].Split(',').Take(100)){
        var parts=token.Split('.');uint id;long stamp;
        if(parts.Length!=2||!uint.TryParse(parts[0],out id)||!long.TryParse(parts[1],out stamp))continue;
        try{
          var old=listener.GetNotification(id);
          if(old==null||old.CreationTime.ToUnixTimeMilliseconds()!=stamp)continue;
          listener.RemoveNotification(id);
          removed.Add(id);
        }catch{}
      }
      return new {status="ok",removed};
    }
    var request=listener.GetNotificationsAsync(NotificationKinds.Toast);
    while(request.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(10);
    // The persistent status strip receives counts only. Never extract toast text here.
    if(args.Length>0 && args[0]=="counts"){
      var counts=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
      var names=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
      // Include only identity metadata when the shell needs to match snoozed items.
      bool detailed=args.Length>1&&args[1]=="detailed";
      var tokens=new Dictionary<string,List<string>>(StringComparer.OrdinalIgnoreCase);
      foreach(var n in request.GetResults().OrderByDescending(n=>n.CreationTime)){
        try{
          var key=n.AppInfo.AppUserModelId;
          if(!counts.ContainsKey(key)){counts[key]=0;names[key]=n.AppInfo.DisplayInfo.DisplayName;}
          counts[key]++;
          if(detailed){
            if(!tokens.ContainsKey(key))tokens[key]=new List<string>();
            tokens[key].Add(n.Id+"."+n.CreationTime.ToUnixTimeMilliseconds());
          }
        }catch{}
      }
      return new {status="ok",items=counts.Select(p=>new {appId=p.Key,name=names[p.Key],count=p.Value,tokens=detailed?tokens[p.Key].ToArray():null}).ToArray()};
    }
    var rows=new List<object>();
    foreach(var n in request.GetResults().OrderByDescending(n=>n.CreationTime).Take(100)){
      string name="",appId="",title="",body="";
      try{appId=n.AppInfo.AppUserModelId;name=n.AppInfo.DisplayInfo.DisplayName;}catch{}
      try{
        var binding=n.Notification.Visual.GetBinding(KnownNotificationBindings.ToastGeneric)??n.Notification.Visual.Bindings.FirstOrDefault();
        if(binding!=null){
          var lines=binding.GetTextElements().Select(t=>t.Text).Where(t=>!String.IsNullOrWhiteSpace(t)).ToArray();
          title=Limit(lines.FirstOrDefault(),200);
          body=Limit(String.Join("\n",lines.Skip(1)),1200);
        }
      }catch{}
      rows.Add(new {id=n.Id,appId,name,title,body,time=n.CreationTime.ToUnixTimeMilliseconds()});
    }
    return new {status="ok",items=rows};
  }
  static void Main(string[] args){
    string json;
    try{json=new JavaScriptSerializer().Serialize(Run(args));}
    catch(Exception e){json="{\"status\":\"error\",\"code\":"+e.HResult+"}";}
    var bytes=Encoding.UTF8.GetBytes(json);
    using(var stdout=Console.OpenStandardOutput())stdout.Write(bytes,0,bytes.Length);
  }
}
