using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Web.Script.Serialization;

class WindowSwitch {
  static readonly Dictionary<IntPtr,string> cachedIcons=new Dictionary<IntPtr,string>();
  [DllImport("user32.dll",EntryPoint="GetClassLongPtrW")] static extern IntPtr GetClassLongPtr(IntPtr w,int index);
  [DllImport("user32.dll",EntryPoint="SendMessageTimeoutW")] static extern IntPtr SendMessageTimeout(IntPtr w,uint msg,IntPtr param,IntPtr data,uint flags,uint timeout,out IntPtr result);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint rights,bool inherit,int pid);
  [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr process,out long created,out long exited,out long kernel,out long user);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder text,int max);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr handle,uint flags,StringBuilder path,ref uint size);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)] static extern int GetApplicationUserModelId(IntPtr handle,ref uint size,StringBuilder id);
  internal static string WindowIcon(IntPtr w){
    try{
      IntPtr h;
      SendMessageTimeout(w,0x7f,new IntPtr(1),IntPtr.Zero,2,65,out h);
      if(h==IntPtr.Zero)h=GetClassLongPtr(w,-14);
      if(h==IntPtr.Zero)SendMessageTimeout(w,0x7f,IntPtr.Zero,IntPtr.Zero,2,65,out h);
      if(h==IntPtr.Zero)return null;
      string cached;
      lock(cachedIcons)if(cachedIcons.TryGetValue(h,out cached))return cached;
      using(var copy=(Icon)Icon.FromHandle(h).Clone())
      using(var image=copy.ToBitmap())
      using(var mem=new MemoryStream()){
        image.Save(mem,ImageFormat.Png);
        lock(cachedIcons){
          if(cachedIcons.Count>=128)cachedIcons.Clear();
          return cachedIcons[h]="data:image/png;base64,"+Convert.ToBase64String(mem.ToArray());
        }
      }
    }catch{return null;}
  }
  delegate bool Visitor(IntPtr hwnd, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent,Visitor cb,IntPtr data);
  // A UWP frame belongs to a shared process. Only its CoreWindow identifies the app.
  static int FrameClient(IntPtr frame,int owner,out string appId){
    int client=0;string name=null;
    EnumChildWindows(frame,delegate(IntPtr h,IntPtr unused){
      int pid;
      if(GetWindowThreadProcessId(h,out pid)==0||pid==owner)return true;
      var text=new StringBuilder(256);
      if(GetClassName(h,text,256)==0||text.ToString()!="Windows.UI.Core.CoreWindow")return true;
      client=pid;
      var handle=OpenProcess(0x1000,false,pid);
      if(handle!=IntPtr.Zero)try{
        text.Clear();uint n=256;
        if(GetApplicationUserModelId(handle,ref n,text)==0)name=text.ToString();
      }finally{CloseHandle(handle);}
      return false;
    },IntPtr.Zero);
    appId=name;return client;
  }
  [DllImport("user32.dll")] static extern bool EnumWindows(Visitor cb, IntPtr data);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, int flag);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr w,StringBuilder text,int max);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w,int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out int pid);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w,int key,out int val,int size);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr w,int mode);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr w);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w,int msg,IntPtr from,IntPtr data);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int width,int height,uint flags);
  // A successful foreground request can precede restore and actual activation.
  // Do not report the tap as handled while the launcher is still on top.
  static bool RestoreAndCheck(IntPtr target,int pid,int launcher){
    if(IsIconic(target)){
      ShowWindowAsync(target,9);
      for(int i=0;i<24&&IsIconic(target);i++)System.Threading.Thread.Sleep(10);
    }
    if(GetForegroundWindow()!=target)SetForegroundWindow(target);
    int consecutive=0;
    for(int i=0;i<22;i++){
      IntPtr front=GetForegroundWindow();
      int actual;
      if(GetWindowThreadProcessId(target,out actual)==0||actual!=pid||!IsWindowVisible(target))return false;
      // A save dialog belonging to the selected window also counts as foreground.
      bool selected=front==target;
      for(int depth=0;!selected&&front!=IntPtr.Zero&&depth<8;depth++){
        front=GetWindow(front,4);
        selected=front==target;
      }
      consecutive=selected&&!IsIconic(target)?consecutive+1:0;
      if(consecutive>=3)return true;
      if(i==7&&!selected&&!IsIconic(target)&&
         GetWindowThreadProcessId(GetForegroundWindow(),out actual)!=0&&actual==launcher)
        SetForegroundWindow(target);
      System.Threading.Thread.Sleep(10);
    }
    return false;
  }
  static int Main(string[] args) {
    // A GUI subprocess has no console code page. Only list writes to the IPC pipe.
    return Run(args,json=>{
      var data=Encoding.UTF8.GetBytes(json);
      var stream=Console.OpenStandardOutput();
      stream.Write(data,0,data.Length);
      stream.Flush();
    });
  }
  public static int Run(string[] args,Action<string> output) {
    int own;
    if(args.Length<2 || !int.TryParse(args[1],out own)) return 11;
    // The flyout can hand focus back only while it is itself in front.
    // Never unminimize a window or follow focus to a different application.
    if(args[0]=="return"){
      long panel,handle;int pid,actual;
      if(args.Length!=4||!long.TryParse(args[2],out panel)||panel<=0)return 42;
      var pair=args[3].Split('-');
      if(pair.Length!=2||!long.TryParse(pair[0],out handle)||handle<=0||!int.TryParse(pair[1],out pid)||pid==own)return 43;
      var top=new IntPtr(panel);var target=new IntPtr(handle);
      if(GetWindowThreadProcessId(top,out actual)==0||actual!=own||GetForegroundWindow()!=top)return 44;
      if(GetWindowThreadProcessId(target,out actual)==0||actual!=pid||!IsWindowVisible(target)||IsIconic(target))return 45;
      int cloaked;
      if(DwmGetWindowAttribute(target,14,out cloaked,4)==0&&cloaked!=0)return 46;
      if(GetForegroundWindow()!=top)return 47;
      return SetForegroundWindow(target)?0:48;
    }
    // The launcher desktop is an opaque divider. The chosen workspace goes
    // above it. Never minimize, hide or resize other apps to switch workspaces.
    IntPtr divider=IntPtr.Zero;
    if(args[0]=="workspace"){
      long raw;int parent;
      if(args.Length<4||!long.TryParse(args[2],out raw)||raw==0)return 12;
      divider=new IntPtr(raw);
      if(GetWindowThreadProcessId(divider,out parent)==0||parent!=own||
         !IsWindowVisible(divider)||IsIconic(divider)||(GetWindowLong(divider,-20)&8)!=0)return 13;
      var list=new List<string>(args);
      list.RemoveAt(2);list[0]="group";args=list.ToArray();
    }
    var entries=new List<object>();
    var batch=args[0]=="close-list"?new HashSet<string>(new List<string>(args).GetRange(2,args.Length-2)):null;
    bool park=args[0]=="park"&&args.Length>=4;
    var group=(park||args[0]=="group")&&args.Length>2?new Dictionary<string,IntPtr>():null;
    bool ok=false;
    EnumWindows(delegate(IntPtr w,IntPtr unused) {
      int pid,cloaked;
      uint tid=GetWindowThreadProcessId(w,out pid);
      if(pid==own || !IsWindowVisible(w) || (GetWindowLong(w,-20)&0x80)!=0 ||
         GetWindow(w,4)!=IntPtr.Zero || (DwmGetWindowAttribute(w,14,out cloaked,4)==0 && cloaked!=0)) return true;
      var title=new StringBuilder(220);
      if(GetWindowText(w,title,title.Capacity)==0 || title.ToString()=="Program Manager") return true;
      string id=w.ToInt64()+"-"+pid;
      if(args[0]=="back" && w==GetForegroundWindow()){
        ok=PostMessage(w,0x0319,w,new IntPtr(1<<16)); // APPCOMMAND_BROWSER_BACKWARD
        return false;
      }
      if(group!=null){
        if(Array.IndexOf(args,id,2)>=0)group[id]=w;
        return group.Count<args.Length-2;
      }
      if(batch!=null){
        if(batch.Remove(id)&&PostMessage(w,0x0010,IntPtr.Zero,IntPtr.Zero))entries.Add(id);
        return batch.Count>0;
      }
      if(args[0]=="close" && args.Length==3 && id==args[2]){
        // Normal window close; never terminate the process or discard work.
        ok=PostMessage(w,0x0010,IntPtr.Zero,IntPtr.Zero);
        return false;
      }
      if(args[0]=="focus" && args.Length==3 && id==args[2]){
        ok=RestoreAndCheck(w,pid,own);
        return false;
      }
      if(args[0]=="list"){
        string file=null,appId=null,instance=null;
        var handle=OpenProcess(0x1000,false,pid);
        if(handle!=IntPtr.Zero)try{
          uint n=2048;var text=new StringBuilder((int)n);
          if(QueryFullProcessImageName(handle,0,text,ref n))file=text.ToString();
          n=2048;
          if(GetApplicationUserModelId(handle,ref n,text)==0)appId=text.ToString();
          long created,exited,kernel,user;int check;
          // FILETIME as text preserves all bits in JavaScript. No document titles in the identity.
          text.Clear();
          if(GetProcessTimes(handle,out created,out exited,out kernel,out user)&&created>0&&
             GetClassName(w,text,220)>0&&tid!=0&&tid==GetWindowThreadProcessId(w,out check)&&check==pid)
            instance=created.ToString("x16")+"."+tid.ToString("x")+"."+text.ToString();
        }finally{CloseHandle(handle);}
        int client=0;
        if(file!=null&&file.EndsWith(@"\ApplicationFrameHost.exe",StringComparison.OrdinalIgnoreCase)){
          string hosted;client=FrameClient(w,pid,out hosted);
          if(hosted!=null)appId=hosted;
        }
        entries.Add(new {id=id,title=title.ToString(),file=file,appId=appId,client=client,instance=instance,minimized=IsIconic(w),icon=WindowIcon(w)});
      }
      return true;
    },IntPtr.Zero);
    if(group!=null){
      if(group.Count!=args.Length-2)return 14;
      if(park){
        // The first member is a guard, never a minimize target. A foreground
        // change cancels pending work. Only other explicitly named members qualify.
        var active=group[args[2]];
        for(int i=3;i<args.Length;i++){
          int pid;var w=group[args[i]];
          if(GetForegroundWindow()!=active||IsIconic(active)||
             GetWindowThreadProcessId(active,out pid)==0||active.ToInt64()+"-"+pid!=args[2])return 32;
          if(w==active||GetWindowThreadProcessId(w,out pid)==0||w.ToInt64()+"-"+pid!=args[i])return 33;
          if(!IsIconic(w)&&!ShowWindowAsync(w,7))return 34;
        }
        return 0;
      }
      // The activation target needs to be a normal window for a divider.
      // Keep floating utility windows and the always-visible dock above the desk.
      IntPtr lowest=IntPtr.Zero;
      for(int i=args.Length-1;i>=2;i--){
        var w=group[args[i]];
        int pid;GetWindowThreadProcessId(w,out pid);
        if(w.ToInt64()+"-"+pid!=args[i])return 15;
        if(IsIconic(w)){
          ShowWindowAsync(w,9);
          for(int k=0;k<20&&IsIconic(w);k++)System.Threading.Thread.Sleep(10);
        }
        if(IsIconic(w)||GetWindowThreadProcessId(w,out pid)==0||w.ToInt64()+"-"+pid!=args[i])return 16;
        if(!SetWindowPos(w,IntPtr.Zero,0,0,0,0,divider==IntPtr.Zero?0x4213u:0x0213u))return 17;
        if(lowest==IntPtr.Zero&&(GetWindowLong(w,-20)&8)==0)lowest=w;
      }
      if(divider!=IntPtr.Zero&&lowest!=IntPtr.Zero){
        int pid;
        if(GetWindowThreadProcessId(divider,out pid)==0||pid!=own)return 18;
        // Put our desktop immediately after the lowest normal member.
        // Never pass a topmost insert-after handle for a non-topmost desktop.
        if((GetWindowLong(lowest,-20)&8)!=0||!SetWindowPos(divider,lowest,0,0,0,0,0x0213))return 19;
      }
      var first=group[args[2]];
      for(int i=0;i<20&&IsIconic(first);i++)System.Threading.Thread.Sleep(10);
      if(GetForegroundWindow()!=first)SetForegroundWindow(first);
      for(int i=0;i<20&&GetForegroundWindow()!=first;i++)System.Threading.Thread.Sleep(10);
      return GetForegroundWindow()==first?0:31;
    }
    if(batch!=null||args[0]=="list"){
      output(new JavaScriptSerializer{MaxJsonLength=16777216}.Serialize(entries));
      return 0;
    }
    return ok?0:1;
  }
}
