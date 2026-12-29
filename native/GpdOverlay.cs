using System;
using System.IO;
using System.Diagnostics;
using System.Text;

// GPD Tool has a full-screen, always-on-top overlay and hides to the tray
// when it loses focus. Keep the launcher dock accessible during that overlay.
partial class TabletPanel {
  static IntPtr overlayGpd;
  static int gpdOwner;
  static bool IsGpdWindow(IntPtr window,out int id){
    id=0;
    if(window==IntPtr.Zero||GetWindowThreadProcessId(window,out id)==0||id==launcher)return false;
    var cls=new StringBuilder(32);
    GetClassName(window,cls,cls.Capacity);
    if(cls.ToString()!="GPDTool")return false;
    try{
      string file=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"GPD","GPDTool.exe");
      using(var p=Process.GetProcessById(id))
        return string.Equals(p.MainModule.FileName,file,StringComparison.OrdinalIgnoreCase);
    }catch{return false;}
  }
  static void ReleaseGpd(){
    if(overlayGpd==IntPtr.Zero)return;
    if(Owned(overlayGpd,gpdOwner))SetWindowPos(overlayGpd,new IntPtr(-1),0,0,0,0,0x4013);
    overlayGpd=IntPtr.Zero;
  }
  static void SyncGpd(IntPtr fg,bool probe){
    if(overlayGpd!=IntPtr.Zero){
      if(!Owned(overlayGpd,gpdOwner)||!IsWindowVisible(overlayGpd)||IsIconic(overlayGpd))ReleaseGpd();
      else if(overlayGpd==fg&&(GetWindowLong(fg,-20)&8)!=0)
        SetWindowPos(fg,new IntPtr(-2),0,0,0,0,0x4013);
      return;
    }
    int id;
    // On a warm launch, GPD becomes foreground before it sets WS_EX_TOPMOST.
    if(!probe||fg==IntPtr.Zero||(GetWindowLong(fg,-20)&8)==0||!IsWindowVisible(fg)||IsIconic(fg)||!IsGpdWindow(fg,out id))return;
    if(SetWindowPos(fg,new IntPtr(-2),0,0,0,0,0x4013)){
      overlayGpd=fg;gpdOwner=id;
    }
  }
  static bool DismissGpd(){
    var fg=GetForegroundWindow();int pid;
    return IsGpdWindow(fg,out pid)&&GetForegroundWindow()==fg&&ShowWindowAsync(fg,6);
  }
}
