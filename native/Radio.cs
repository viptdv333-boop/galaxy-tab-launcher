using System;
using Windows.Devices.Radios;
using System.Web.Script.Serialization;
class RadioControl {
  static T Wait<T>(Windows.Foundation.IAsyncOperation<T> operation) {
    while(operation.Status==Windows.Foundation.AsyncStatus.Started) System.Threading.Thread.Sleep(30);
    return operation.GetResults();
  }
  static int Main(string[] args) {
    try {
      if(args[0]!="read" && Wait(Radio.RequestAccessAsync())!=RadioAccessStatus.Allowed) return 1;
      bool? wifi=null,bluetooth=null;
      foreach (var r in Wait(Radio.GetRadiosAsync())) {
        if (r.Kind!=RadioKind.WiFi && r.Kind!=RadioKind.Bluetooth) continue;
        if (r.Kind.ToString().ToLowerInvariant()==args[0]) {
          if(Wait(r.SetStateAsync(args[1]=="1"?RadioState.On:RadioState.Off))!=RadioAccessStatus.Allowed) return 2;
          System.Threading.Thread.Sleep(350);
        }
        if(r.State!=RadioState.On && r.State!=RadioState.Off) continue;
        if(r.Kind==RadioKind.WiFi) wifi=r.State==RadioState.On;
        else bluetooth=r.State==RadioState.On;
      }
      Console.Write(new JavaScriptSerializer().Serialize(new {wifi=wifi,bluetooth=bluetooth}));
      return 0;
    } catch {return 3;}
  }
}
