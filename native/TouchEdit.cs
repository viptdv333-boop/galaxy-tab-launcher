using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Automation;
using System.Threading;

// Only consider a fresh touch/pen contact. No text, names, UI trees or
// keyboard events are collected. A DOM input generally has no native caret.
static class TouchEdit {
  [StructLayout(LayoutKind.Sequential)] struct LastInput{ public int size;public uint tick; }
  [StructLayout(LayoutKind.Sequential)] struct Cursor{ public int size,flags;public IntPtr icon;public int x,y; }
  [StructLayout(LayoutKind.Sequential)] struct Info{
    public int size,flags;public IntPtr active,focus,capture,menu,move,caret;
    public int l,t,r,b;
  }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput info);
  [DllImport("user32.dll")] static extern bool GetCursorInfo(ref Cursor info);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(int thread,ref Info info);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(long point);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder name,int length);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  static uint last;
  static int busy;
  static string ready;
  static int version;
  static string lastWebField;
  static IntPtr lastWindow;
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,int parent);
  public static string WebResult(){return Interlocked.Exchange(ref ready,null);}
  static void WebEdit(IntPtr fg,int pid,uint started){
    int generation=version;
    if(Interlocked.CompareExchange(ref busy,1,0)!=0)return;
    // Never block layout, hotkeys or gestures on a third-party UI provider.
    ThreadPool.QueueUserWorkItem(_=>{
      try{
        // Suppressed cursor coordinates may still refer to the last mouse
        // position. Use only bounds and the focused element's opaque runtime id.
        Thread.Sleep(65);
        var el=AutomationElement.FocusedElement;
        bool editable=el!=null&&el.Current.ControlType==ControlType.Edit&&
          el.Current.IsEnabled&&el.Current.HasKeyboardFocus&&!el.Current.IsOffscreen&&
          object.Equals(el.GetCurrentPropertyValue(ValuePattern.IsReadOnlyProperty,true),false);
        string signature="dismiss",location="dismiss";
        if(editable){
          var b=el.Current.BoundingRectangle;
          if(b.IsEmpty||b.Width<=0||b.Height<=0)return;
          int x=(int)(b.X+b.Width/2),y=(int)(b.Y+b.Height/2);
          if(GetAncestor(WindowFromPoint(((long)y<<32)|(uint)x),2)!=fg)return;
          signature=String.Join(".",el.GetRuntimeId());
          location=x+" "+(int)Math.Min(b.Bottom,y+110);
        }
        if(fg!=GetForegroundWindow()||unchecked((uint)Environment.TickCount-started)>680||version!=generation)return;
        if(lastWebField==signature)return;
        lastWebField=signature;
        Interlocked.Exchange(ref ready,fg.ToInt64()+"-"+pid+" "+location);
      }catch(Exception){}finally{Interlocked.Exchange(ref busy,0);}
    });
  }
  static IntPtr previous;
  public static string Poll(IntPtr fg,int shell){
    if(fg!=lastWindow){
      lastWindow=fg;previous=IntPtr.Zero;
      Interlocked.Increment(ref version);lastWebField=null;Interlocked.Exchange(ref ready,null);
    }
    var input=new LastInput{size=8};
    if(!GetLastInputInfo(ref input)||last==input.tick||unchecked((uint)Environment.TickCount-input.tick)>380)return null;
    if(GetAsyncKeyState(1)<0)return null;
    last=input.tick;
    int pid;
    if(fg==IntPtr.Zero||GetWindowThreadProcessId(fg,out pid)==0||pid==shell){previous=IntPtr.Zero;return null;}
    var cursor=new Cursor{size=Marshal.SizeOf(typeof(Cursor))};
    if(!GetCursorInfo(ref cursor)||(cursor.flags&2)==0)return null;
    var info=new Info{size=Marshal.SizeOf(typeof(Info))};
    if(!GetGUIThreadInfo(0,ref info)||info.active!=fg||info.flags>1||info.focus==IntPtr.Zero){
      previous=IntPtr.Zero;return null;
    }
    var name=new StringBuilder(160);GetClassName(fg,name,name.Capacity);
    string kind=name.ToString().ToLowerInvariant();
    if(kind=="chrome_renderwidgethosthwnd"||kind=="chrome_widgetwin_1"||kind=="mozillawindowclass"){
      previous=IntPtr.Zero;
      WebEdit(fg,pid,input.tick);
      return null;
    }
    if(info.caret!=info.focus){previous=IntPtr.Zero;return null;}
    GetClassName(info.focus,name,name.Capacity);
    kind=name.ToString().ToLowerInvariant();
    if(previous==info.focus)return null;
    if(!(kind=="edit"||kind.StartsWith("richedit")||kind.StartsWith("windowsforms10.edit.")||kind.StartsWith("windowsforms10.richedit.")))return null;
    if((GetWindowLong(info.focus,-16)&0x800)!=0)return null;
    previous=info.focus;
    return fg.ToInt64()+"-"+pid;
  }
}
