using System;
using System.Text;
using System.Web.Script.Serialization;
using Windows.Media.Miracast;
using Windows.Management.Deployment;
using System.Linq;
using System.Threading;
using System.Diagnostics;
using System.ComponentModel;
using System.IO;

class ProjectionInfo {
  static string Install(){
    // Only the signed Windows installer receives elevation, with this one fixed capability.
    try{
      var directory=Environment.SystemDirectory;
      var info=new ProcessStartInfo(Path.Combine(directory,"Dism.exe"),
        "/Online /Add-Capability /CapabilityName:App.WirelessDisplay.Connect~~~~0.0.1.0 /NoRestart /Quiet"){
        WorkingDirectory=directory,UseShellExecute=true,Verb="runas",WindowStyle=ProcessWindowStyle.Hidden
      };
      using(var p=Process.Start(info)){
        p.WaitForExit();
        return p.ExitCode==0?"done":p.ExitCode==3010?"restart":"error";
      }
    }catch(Win32Exception ex){return ex.NativeErrorCode==1223?"cancel":"error";}
    catch{return "error";}
  }
  [MTAThread]
  static void Main(string[] args){
    Console.OutputEncoding=new UTF8Encoding(false);
    var serializer=new JavaScriptSerializer();
    if(args.Length==1&&args[0]=="install"){
      Console.Write(serializer.Serialize(new {result=Install()}));return;
    }
    if(args.Length!=0)return;
    string name=null;
    string wifi=null,listen=null,appId=null;
    bool? installed=null;
    try{
      var receiver=new MiracastReceiver();
      var status=receiver.GetStatus();
      wifi=status.WiFiStatus.ToString();
      listen=status.ListeningStatus.ToString();
      try{name=receiver.GetCurrentSettings().FriendlyName;}catch{}
    }catch{}
    try{
      var all=new PackageManager().FindPackagesForUser("","Microsoft.PPIProjection_cw5n1h2txyewy");
      var p=all.FirstOrDefault();
      installed=p!=null;
      if(p!=null){
        var op=p.GetAppListEntriesAsync();
        for(int k=0;k<100&&(int)op.Status==0;k++)Thread.Sleep(20);
        var app=op.GetResults().FirstOrDefault();
        if(app!=null)appId=app.AppUserModelId;
      }
    }catch{}
    Console.Write(serializer.Serialize(new {wifi=wifi,listen=listen,installed=installed,appId=appId,
      name=String.IsNullOrWhiteSpace(name)?Environment.MachineName:name}));
  }
}