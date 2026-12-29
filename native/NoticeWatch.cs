using System;
using System.Threading;
using System.Linq;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

// Emits invalidations only. The parent owns the opt-in, filtering and storage.
class NoticeWatch {
  static void Changed(UserNotificationListener sender,UserNotificationChangedEventArgs args){
    try{Console.WriteLine("changed");}catch{}
  }
  // Some desktop builds allow enumeration but not the foreground event.
  // Reuse the same listener; compare only Windows IDs and creation times.
  static int Poll(UserNotificationListener source){
    using(var done=new ManualResetEvent(false)){
      var worker=new Thread(delegate(){
        try{Console.ReadLine();done.Set();}catch{}
      });
      worker.IsBackground=true;worker.Start();
      string previous=null;
      while(!done.WaitOne(0)){
        try{
          if(source.GetAccessStatus()!=UserNotificationListenerAccessStatus.Allowed)return 2;
          var request=source.GetNotificationsAsync(NotificationKinds.Toast);
          int waits=0;
          while(request.Status==Windows.Foundation.AsyncStatus.Started){
            if(done.WaitOne(30))return 0;
            if(++waits>200){request.Cancel();return 3;}
          }
          string signature=String.Join(",",request.GetResults().Select(n=>n.Id+"."+n.CreationTime.ToUnixTimeMilliseconds()).OrderBy(t=>t));
          if(previous!=signature)Console.WriteLine(previous==null?"ready-poll":"changed");
          previous=signature;
        }catch{if(previous==null)return 4;}
        if(done.WaitOne(1500))break;
      }
    }
    return 0;
  }
  [MTAThread] static int Main(){
    try{
      var source=UserNotificationListener.Current;
      if(source.GetAccessStatus()!=UserNotificationListenerAccessStatus.Allowed)return 2;
      try{source.NotificationChanged+=Changed;}
      catch{return Poll(source);}
      try{
        Console.WriteLine("ready");
        Console.ReadLine(); // EOF on launcher exit, or stop when history is disabled
      }finally{source.NotificationChanged-=Changed;}
      return 0;
    }catch(Exception ex){Console.Error.WriteLine(ex.GetType().Name+" "+ex.HResult.ToString("X"));return 1;}
  }
}
