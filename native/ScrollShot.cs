using System;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using System.Text;

// Only address the specific control under the captured area. No mouse movement,
// focus changes, synthetic global input, scrolling other windows or cross-desktop input.
internal static class ScrollShot {
  [StructLayout(LayoutKind.Sequential)] internal struct Point { internal int X,Y; }
  [StructLayout(LayoutKind.Sequential)] struct ScrollInfo {
    public int size,mask,min,max,page,pos,track;
  }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr w,uint flags);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out uint pid);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder sb,int max);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool GetScrollInfo(IntPtr w,int bar,ref ScrollInfo info);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool PostMessage(IntPtr w,int msg,IntPtr wp,IntPtr lp);
  static string Kind(IntPtr w){
    var sb=new StringBuilder(256);GetClassName(w,sb,256);return sb.ToString();
  }
  static string Target(IntPtr w,uint ownPid){
    uint pid,rootPid;
    IntPtr root=GetAncestor(w,2);
    if(w==IntPtr.Zero||root==IntPtr.Zero||!IsWindowEnabled(w)||!IsWindowVisible(w))return null;
    if(GetWindowThreadProcessId(w,out pid)==0||GetWindowThreadProcessId(root,out rootPid)==0||pid==ownPid||rootPid==ownPid)return null;
    return root.ToInt64()+"-"+rootPid+"-"+w.ToInt64()+"-"+pid;
  }
  static bool CanScroll(IntPtr w,Point pt){
    var info=new ScrollInfo{size=Marshal.SizeOf(typeof(ScrollInfo)),mask=7};
    if(GetScrollInfo(w,1,ref info)&&info.max-info.min>=Math.Max(1,info.page))return info.pos+Math.Max(1,info.page)<=info.max;
    string kind=Kind(w);
    // Embedded browsers sometimes expose no UIA scroll pattern until an
    // accessibility client attaches. Motion is verified from the next frame.
    if(kind.Contains("Chrome_RenderWidgetHostHWND")||kind=="MozillaWindowClass"||kind=="Internet Explorer_Server")return true;
    try{
      var element=AutomationElement.FromPoint(new System.Windows.Point(pt.X,pt.Y));
      var tree=TreeWalker.ControlViewWalker;
      for(int depth=0;element!=null&&depth<15;depth++,element=tree.GetParent(element)){
        var type=element.Current.ControlType;
        if(type==ControlType.Spinner||type==ControlType.ComboBox||type==ControlType.Slider)return false;
        object obj;
        if(element.TryGetCurrentPattern(ScrollPattern.Pattern,out obj)){
          var current=((ScrollPattern)obj).Current;
          if(current.VerticallyScrollable)return current.VerticalScrollPercent<100;
        }
        if(type==ControlType.Window)break;
      }
    }catch{}
    return false;
  }
  // Some controls expose UI Automation scrolling but ignore posted wheel
  // messages. Only scroll an ancestor of the element at the selected point.
  static bool AutomationStep(Point pt){
    try{
      var element=AutomationElement.FromPoint(new System.Windows.Point(pt.X,pt.Y));
      var tree=TreeWalker.ControlViewWalker;
      for(int depth=0;element!=null&&depth<15;depth++,element=tree.GetParent(element)){
        var type=element.Current.ControlType;
        if(type==ControlType.Spinner||type==ControlType.ComboBox||type==ControlType.Slider)return false;
        object obj;
        if(element.TryGetCurrentPattern(ScrollPattern.Pattern,out obj)){
          var pattern=(ScrollPattern)obj;
          var state=pattern.Current;
          if(state.VerticallyScrollable&&state.VerticalScrollPercent<100){
            pattern.Scroll(ScrollAmount.NoAmount,ScrollAmount.SmallIncrement);
            return true;
          }
        }
        if(type==ControlType.Window)break;
      }
    }catch{}
    return false;
  }
  internal static bool Wheel(IntPtr w,Point pt,int ticks){
    if(ticks<1||ticks>5||pt.X<short.MinValue||pt.X>short.MaxValue||pt.Y<short.MinValue||pt.Y>short.MaxValue)return false;
    if(GetAsyncKeyState(0x11)<0||GetAsyncKeyState(0x10)<0||GetAsyncKeyState(0x12)<0)return false;
    // A full wheel notch is over 330 logical pixels in the browser on this tablet.
    // Chromium accepts fractional deltas. Traditional controls expect a full notch.
    var root=Kind(GetAncestor(w,2));
    int delta=root.StartsWith("Chrome_WidgetWin")||root=="MozillaWindowClass"?30:120;
    return PostMessage(w,0x020A,new IntPtr((-delta*ticks)<<16),new IntPtr((pt.X&65535)|(pt.Y<<16)));
  }
  [MTAThread] static int Main(string[] args){
    try{
      SetThreadDpiAwarenessContext(new IntPtr(-4));
      int x,y,ticks;uint own;
      if(args.Length!=6||!Int32.TryParse(args[1],out x)||!Int32.TryParse(args[2],out y)||!UInt32.TryParse(args[3],out own)||!Int32.TryParse(args[5],out ticks))return 1;
      Point pt=new Point{X=x,Y=y};var w=WindowFromPoint(pt);var token=Target(w,own);
      if(token==null)return 2;
      if(args[0]=="probe"){
        if(!CanScroll(w,pt))return 3;
      }else{
        if(args[4]!=token)return 4;
        if(args[0]=="step"){
          if(!Wheel(w,pt,ticks))return 5;
        }else if(args[0]=="uia-step"){
          if(!AutomationStep(pt))return 5;
        }else if(args[0]!="check")return 6;
      }
      using(var stdout=Console.OpenStandardOutput()){
        var bytes=Encoding.ASCII.GetBytes(token);stdout.Write(bytes,0,bytes.Length);
      }
      return 0;
    }catch{return 7;}
  }
}
