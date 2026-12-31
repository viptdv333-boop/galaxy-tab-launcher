using System;
using System.Drawing;
using System.Threading;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Windows owns the notification area. No second quick-settings window or edge gesture.
internal static class AndroidTray {
    private sealed class Hotkey : Control {
        [DllImport("user32.dll",SetLastError=true)]static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
        [DllImport("user32.dll")]static extern bool UnregisterHotKey(IntPtr h,int id);
        bool registered;
        internal Action activate;
        internal bool Bind(){
            // Control + Alt + F10, ignore keyboard repeat.
            registered=RegisterHotKey(Handle,1,0x4003,(uint)Keys.F10);
            GalaxyShell.Log(registered?"Ctrl+Alt+F10 ready":"Hotkey unavailable "+Marshal.GetLastWin32Error());
            return registered;
        }
        protected override void WndProc(ref Message m){
            if(m.Msg==0x0312 && m.WParam.ToInt32()==1 && registered){
                GalaxyShell.Log("Windows hotkey");
                activate();return;
            }
            base.WndProc(ref m);
        }
        protected override void OnHandleDestroyed(EventArgs e){
            if(registered){UnregisterHotKey(Handle,1);registered=false;}
            base.OnHandleDestroyed(e);
        }
    }
    const string OpenEvent=@"Local\GalaxyLauncherOpen";
    internal static bool RequestOpen(){
        EventWaitHandle signal;
        if(!EventWaitHandle.TryOpenExisting(OpenEvent,out signal))return false;
        using(signal)return signal.Set();
    }
    internal static void Run(){
        using(var icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath))
        using(var tray=new NotifyIcon{Icon=icon,Text=ShellText.T("Перейти в Android")}){
            while(WaitForClick(tray))GalaxyShell.SwitchDesktop();
        }
    }
    static bool WaitForClick(NotifyIcon tray){
        bool first,requested=false;
        using(var stop=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\GalaxyTabletReturn",out first)){
            if(!first)return false;
            using(var open=new EventWaitHandle(false,EventResetMode.AutoReset,OpenEvent))
            using(var context=new ApplicationContext())
            using(var dispatcher=new Hotkey()){
                // A direct launch via the legacy shortcut still dismisses this icon.
                dispatcher.CreateControl();
                var pending=ThreadPool.RegisterWaitForSingleObject(stop,delegate(object state,bool timeout){
                    try{dispatcher.BeginInvoke((Action)context.ExitThread);}
                    catch(InvalidOperationException){}
                },null,Timeout.Infinite,true);
                dispatcher.activate=delegate{
                    if(requested)return;
                    requested=true;
                    context.ExitThread();
                };
                var launch=ThreadPool.RegisterWaitForSingleObject(open,delegate(object state,bool timeout){
                    try{dispatcher.BeginInvoke(dispatcher.activate);}
                    catch(InvalidOperationException){}
                },null,Timeout.Infinite,true);
                tray.Text=dispatcher.Bind()?ShellText.T("Перейти в Android")+"   ·   Ctrl + Alt + F10":ShellText.T("Перейти в Android");
                EventHandler click=delegate(object sender,EventArgs e){
                    var mouse=e as MouseEventArgs;
                    if(mouse!=null && mouse.Button!=MouseButtons.Left)return;
                    GalaxyShell.Log("Tray tap");
                    dispatcher.activate();
                };
                tray.Click+=click;
                try{
                    tray.Visible=true;
                    GalaxyShell.Log("Android tray ready");
                    Application.Run(context);
                }finally{
                    tray.Click-=click;
                    tray.Visible=false;
                    launch.Unregister(null);
                    pending.Unregister(null);
                }
                return requested;
            }
        }
    }
}