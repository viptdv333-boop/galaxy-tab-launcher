using System;
using System.Runtime.InteropServices;
using Microsoft.Win32;
class Theme {
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]
  static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,string text,uint flags,uint timeout,out IntPtr result);
  const string Path=@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
  static void Apply(RegistryKey key,int light) {
    foreach(string name in new[]{"AppsUseLightTheme","SystemUsesLightTheme"}){
      key.SetValue(name,light,RegistryValueKind.DWord);
      if(!light.Equals(key.GetValue(name)))throw new InvalidOperationException(name);
    }
  }
  static int Main(string[] args){
    if(args.Length!=1)return 2;
    if(args[0]=="test"){
      string tmp=@"Software\GalaxyTabLauncher\Tests\"+Guid.NewGuid().ToString("N");
      try{using(var key=Registry.CurrentUser.CreateSubKey(tmp)){Apply(key,1);Apply(key,0);}}
      finally{Registry.CurrentUser.DeleteSubKey(tmp,false);}
      return 0;
    }
    if(args[0]!="dark"&&args[0]!="light")return 2;
    try{
      using(var key=Registry.CurrentUser.CreateSubKey(Path))Apply(key,args[0]=="light"?1:0);
      IntPtr result;
      SendMessageTimeout(new IntPtr(0xffff),0x001A,IntPtr.Zero,"ImmersiveColorSet",2,120,out result);
      return 0;
    }catch{return 1;}
  }
}
