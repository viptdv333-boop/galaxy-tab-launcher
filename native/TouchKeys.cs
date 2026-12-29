using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;

// Single foreground session. Only send explicit editing keys. Never read text or clipboard data.
class TouchKeys {
  [StructLayout(LayoutKind.Sequential)] struct Info {
    public int size,flags;
    public IntPtr active,focus,capture,menu,move,caret;
    public int l,t,r,b;
  }
  [StructLayout(LayoutKind.Explicit,Size=40)] struct Input {
    [FieldOffset(0)] public int type;
    [FieldOffset(8)] public ushort vk;
    [FieldOffset(10)] public ushort code;
    [FieldOffset(12)] public int flags;
  }
  [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;}
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h,out int id);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(int thread,ref Info info);
  [DllImport("user32.dll")] static extern int SendInput(int n,Input[] inputs,int size);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point p);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,System.Text.StringBuilder text,int size);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h,uint msg,IntPtr w,IntPtr l,uint flags,uint ms,out IntPtr result);
  static IntPtr handle,field;
  static int owner;
  static bool Current(out Info info){
    info=new Info{size=Marshal.SizeOf(typeof(Info))};
    int pid;
    if(handle!=GetForegroundWindow())return false;
    int thread=GetWindowThreadProcessId(handle,out pid);
    if(thread==0||pid!=owner||!GetGUIThreadInfo(thread,ref info)||info.active!=handle||
       info.focus==IntPtr.Zero||(info.flags&30)!=0)return false;
    return field==IntPtr.Zero||field==info.focus;
  }
  // Avoid invoking file history or activating a button when no editor has focus.
  static bool Editing(){
    Info info;
    if(!Current(out info))return false;
    var name=new System.Text.StringBuilder(128);
    GetClassName(field,name,name.Capacity);
    string cls=name.ToString();
    if(cls.Equals("Edit",StringComparison.OrdinalIgnoreCase)||
       cls.StartsWith("WindowsForms10.EDIT.",StringComparison.OrdinalIgnoreCase)||
       cls.StartsWith("RichEdit",StringComparison.OrdinalIgnoreCase)||cls=="Scintilla")return true;
    try{
      var el=AutomationElement.FocusedElement;
      if(el==null||!el.Current.IsEnabled||!el.Current.HasKeyboardFocus)return false;
      var kind=el.Current.ControlType;
      if(kind!=ControlType.Edit&&kind!=ControlType.Document)return false;
      var locked=el.GetCurrentPropertyValue(ValuePattern.IsReadOnlyProperty,true);
      return object.Equals(locked,false)||(locked==AutomationElement.NotSupported&&
        (kind==ControlType.Edit||info.caret==field));
    }catch{return false;}
  }
  static bool WriteKey(string value){
    if(String.IsNullOrEmpty(value)||value.Length>12)return false;
    bool select=value.StartsWith("select-",StringComparison.Ordinal);
    if(select)value=value.Substring(7);
    int vk=0;
    bool ctrl=false,extended=false;
    switch(value){
      case "left":vk=37;break;
      case "up":vk=38;break;
      case "right":vk=39;break;
      case "down":vk=40;break;
      case "home":vk=36;ctrl=true;break;
      case "end":vk=35;ctrl=true;break;
    }
    extended=vk!=0;
    if(!extended){
      if(select)return false;
      switch(value){
        case "enter":vk=13;break;
        case "shift-enter":vk=13;select=true;break;
        case "undo":vk=90;ctrl=true;break;
        case "redo":vk=89;ctrl=true;break;
        case "back":vk=8;break;
        case "all":vk=65;ctrl=true;break;
        case "copy":vk=67;ctrl=true;break;
        case "cut":vk=88;ctrl=true;break;
        case "paste":vk=86;ctrl=true;break;
      }
    }
    int n;
    if(vk!=0)n=1;
    else if(value.Length==1&&!Char.IsControl(value[0])&&!Char.IsSurrogate(value[0]))n=1;
    else if(value.Length==2&&Char.IsSurrogatePair(value,0))n=2;
    else return false;
    if((vk==13||value=="undo"||value=="redo")&&!Editing())return true;
    // Send modifiers and their releases in one input batch.
    var input=new Input[2*(n+(ctrl?1:0)+(select?1:0))];
    int offset=0;
    if(ctrl)input[offset++]=new Input{type=1,vk=17};
    if(select)input[offset++]=new Input{type=1,vk=16};
    for(int i=0;i<n;i++){
      var key=new Input{type=1,vk=(ushort)vk,flags=vk==0?4:extended?1:0,code=vk==0?(ushort)value[i]:(ushort)0};
      input[offset++]=key;key.flags|=2;input[offset++]=key;
    }
    if(select)input[offset++]=new Input{type=1,vk=16,flags=2};
    if(ctrl)input[offset++]=new Input{type=1,vk=17,flags=2};
    foreach(int mod in new int[]{16,17,18,91,92})if(GetAsyncKeyState(mod)<0)return false;
    Info state;
    if(value=="all"){
      var cls=new System.Text.StringBuilder(128);
      GetClassName(field,cls,cls.Capacity);
      // Multiline Win32 EDIT may ignore Ctrl+A. EM_SETSEL does not retrieve text.
      if(cls.ToString().Equals("Edit",StringComparison.OrdinalIgnoreCase)||
         cls.ToString().StartsWith("WindowsForms10.EDIT.",StringComparison.OrdinalIgnoreCase)){
        IntPtr unused;
        return Current(out state)&&SendMessageTimeout(field,0x00B1,IntPtr.Zero,new IntPtr(-1),2,250,out unused)!=IntPtr.Zero;
      }
    }
    return Current(out state)&&SendInput(input.Length,input,40)==input.Length;
  }
  static int Main(string[] args){
    long target;
    if(IntPtr.Size!=8||args.Length!=2||!long.TryParse(args[0],out target)||!int.TryParse(args[1],out owner)||!Console.IsInputRedirected)return 1;
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    handle=new IntPtr(target);
    Info state;
    if(!Current(out state))return 2;
    field=state.focus;
    Point pt=new Point{x=state.r,y=state.b};
    Console.InputEncoding=new System.Text.UTF8Encoding(false);
    if(state.caret!=IntPtr.Zero&&ClientToScreen(state.caret,ref pt))Console.WriteLine("ready "+pt.x+" "+pt.y);
    else Console.WriteLine("ready");
    // Cancel even if no new key is pressed. The window id and focus are
    // checked again synchronously for each individual keystroke.
    using(var timer=new Timer(_=>{Info next;if(!Current(out next))Environment.Exit(0);},null,140,140)){
      string line;
      while((line=Console.ReadLine())!=null)if(!WriteKey(line))return 3;
    }
    return 0;
  }
}
