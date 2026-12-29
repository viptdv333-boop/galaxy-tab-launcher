using System;
using Windows.UI.Shell;
static class FocusState {
  static void Main(){
    try{
      var manager=FocusSessionManager.IsSupported?FocusSessionManager.GetDefault():null;
      if(manager!=null){
        Console.WriteLine(manager.IsFocusActive?"\"active\"":"\"inactive\"");
        return;
      }
    }catch(Exception e){Console.Error.WriteLine(e.HResult.ToString("X8"));}
    Console.WriteLine("\"unavailable\"");
  }
}
