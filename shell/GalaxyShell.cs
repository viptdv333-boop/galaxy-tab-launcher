using System;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.IO;
using System.Threading;
using Microsoft.Win32;

internal static class GalaxyShell {
    static readonly string BinaryDir=AppDomain.CurrentDomain.BaseDirectory;
    static readonly bool Packaged=File.Exists(Path.Combine(BinaryDir,"Galaxy Tab Launcher.exe"));
    static string ResolveRoot(){
        if(Packaged)return BinaryDir;
        string installed=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GalaxyShell");
        if(String.Equals(BinaryDir.TrimEnd(Path.DirectorySeparatorChar),installed,StringComparison.OrdinalIgnoreCase)){
            string config=Path.Combine(installed,"launcher-root.txt");
            if(File.Exists(config)){
                try{
                    string path=File.ReadAllText(config).Trim();
                    if(Path.IsPathRooted(path))return Path.GetFullPath(path);
                }catch(Exception){ /* Allow the Windows fallback even if the config cannot be read. */ }
                return installed;
            }
            return @"Z:\Launcher";
        }
        return Path.GetFullPath(Path.Combine(BinaryDir,".."));
    }
    internal static readonly string Root=ResolveRoot();
    internal static readonly string Exe=Packaged?Path.Combine(Root,"Galaxy Tab Launcher.exe"):Path.Combine(Root,@"node_modules\electron\dist\electron.exe");
    static readonly string Home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GalaxyShell");
    static readonly string Windows=Environment.GetFolderPath(Environment.SpecialFolder.Windows);
    // Only an explicit Windows preference skips the chooser. A failed login
    // changes the countdown default, so the user can still retry Android.
    static readonly string recovery=Path.Combine(Home,"windows-recovery");
    static readonly string marker=Path.Combine(Home,"windows-default");
    // Per-user compatibility switch. It never changes the Windows logon shell.
    static readonly string keepExplorer=Path.Combine(Home,"keep-explorer");
    static bool KeepExplorer(){return File.Exists(keepExplorer);}
    static readonly string policy=@"Software\Microsoft\Windows\CurrentVersion\Policies\System";
    static readonly string[] Required={@"node_modules\electron\dist\electron.exe",@"electron\main.cjs",@"electron\preload.cjs",@"dist\index.html",@"native\TabletPanel.exe",@"native\OsInterop.dll"};
    [DllImport("user32.dll")]static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    [DllImport("user32.dll")]static extern int GetSystemMetrics(int n);
    internal static void Log(string msg){
        try{File.AppendAllText(Path.Combine(Home,"shell.log"),DateTime.Now.ToString("s")+" "+msg+Environment.NewLine);}catch{}
    }
    internal static bool Available(string root){
        if(Packaged){
            foreach(var f in new[]{"Galaxy Tab Launcher.exe",@"resources\app\electron\main.cjs",@"resources\app\electron\preload.cjs",@"resources\app\dist\index.html",@"resources\app\native\TabletPanel.exe",@"resources\app\native\OsInterop.dll"})
                if(!File.Exists(Path.Combine(root,f)))return false;
            return true;
        }
        foreach(var f in Required)if(!File.Exists(Path.Combine(root,f)))return false;
        return true;
    }
    internal static Process Start(string file,string args){
        return Process.Start(new ProcessStartInfo(file,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file)});
    }
    static bool HasExplorer(){return GetShellWindow()!=IntPtr.Zero;}
    static void Desktop(){
        if(!HasExplorer()){
            Start(Path.Combine(Windows,"explorer.exe"),"");
            for(int i=0;i<50&&!HasExplorer();i++)Thread.Sleep(200);
        }
        if(!HasExplorer()){
            Log("Explorer did not register. Showing recovery.");
            if(MessageBox.Show(ShellText.T("Рабочий стол Windows не появился. Вернуть стандартный вход в Windows?"),ShellText.T("Восстановление"),MessageBoxButtons.YesNo,MessageBoxIcon.Warning)==DialogResult.Yes)Restore();
        }else Log("Windows desktop active");
    }
    static int Enable(){
        if(!Available(Root)||!File.Exists(Path.Combine(Windows,"explorer.exe")))return 4;
        var startup=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"Galaxy Tab Launcher.lnk");
        var backup=Path.Combine(Home,"Startup.backup.lnk");
        string self=Application.ExecutablePath;
        using(var key=Registry.CurrentUser.OpenSubKey(policy)){
            if(key!=null&&key.GetValue("Shell")!=null){
                if(!String.Equals(key.GetValue("Shell") as string,self,StringComparison.OrdinalIgnoreCase))return 5;
                if(File.Exists(marker))File.Delete(marker);
                return 0;
            }
        }
        var sid=System.Security.Principal.WindowsIdentity.GetCurrent().User.Value;
        var start=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"reg.exe"),
          "add \"HKU\\"+sid+"\\"+policy+"\" /v Shell /t REG_SZ /d \""+self+"\" /f"){UseShellExecute=true,Verb="runas",WindowStyle=ProcessWindowStyle.Hidden};
        try{
            using(var p=Process.Start(start)){p.WaitForExit();if(p.ExitCode!=0)return 2;}
        }catch(System.ComponentModel.Win32Exception ex){Log("Policy request "+ex.NativeErrorCode);return 3;}
        using(var key=Registry.CurrentUser.OpenSubKey(policy)){
            if(key==null||!String.Equals(key.GetValue("Shell") as string,self,StringComparison.OrdinalIgnoreCase))return 6;
        }
        if(File.Exists(startup)&&!File.Exists(backup))File.Move(startup,backup);
        if(File.Exists(marker))File.Delete(marker);
        Log("Custom shell enabled for current user");return 0;
    }
    static int Restore(bool quiet=false){
        using(var key=Registry.CurrentUser.OpenSubKey(policy)){
            string actual=key==null?null:key.GetValue("Shell") as string;
            if(!String.IsNullOrEmpty(actual)&&!String.Equals(actual,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase)){
                if(!quiet)MessageBox.Show(ShellText.T("Настройка оболочки изменена другим приложением. Откат отменён."));return 2;
            }
            File.WriteAllText(marker,"Windows");
            if(!String.IsNullOrEmpty(actual)){
                var sid=System.Security.Principal.WindowsIdentity.GetCurrent().User.Value;
                var start=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"reg.exe"),
                   "delete \"HKU\\"+sid+"\\"+policy+"\" /v Shell /f"){UseShellExecute=true,Verb="runas",WindowStyle=ProcessWindowStyle.Hidden};
                try{using(var p=Process.Start(start)){p.WaitForExit();if(p.ExitCode!=0)throw new Exception();}}
                catch{if(!quiet)MessageBox.Show(ShellText.T("Вход в Windows выбран. Для полного отключения повторите восстановление с подтверждением Windows."));return 3;}
            }
        }
        Log("Default Windows shell restored");
        if(!quiet)MessageBox.Show(ShellText.T("Обычный рабочий стол Windows будет загружаться при следующем входе."),"Windows");
        return 0;
    }
    static bool Choose(bool recover=false){
        using(var f=new Form())
        using(var clock=new System.Windows.Forms.Timer()){
            double scale=Math.Max(1,GetSystemMetrics(0)/1500.0);
            scale=Math.Min(scale,Math.Max(.6,GetSystemMetrics(0)/620.0));
            int w=(int)(550*scale),h=(int)(218*scale);
            f.Text=ShellText.T("Рабочий стол");f.BackColor=Color.FromArgb(28,30,37);f.ForeColor=Color.White;
            f.StartPosition=FormStartPosition.CenterScreen;f.FormBorderStyle=FormBorderStyle.None;
            f.MaximizeBox=false;f.MinimizeBox=false;
            f.AutoScaleMode=AutoScaleMode.None;f.MaximumSize=f.MinimumSize=f.ClientSize=new Size(w,h);f.TopMost=true;
            f.Font=new Font("Segoe UI",(float)(17*scale),FontStyle.Regular,GraphicsUnit.Pixel);
            var title=new Label{Text=ShellText.T("Выберите рабочий стол"),TextAlign=ContentAlignment.MiddleCenter,Bounds=new Rectangle(0,0,w,h/3)};
            var hint=new Label{TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.LightGray,Bounds=new Rectangle(0,2*h/3,w,h/3)};
            f.Controls.Add(title);f.Controls.Add(hint);
            foreach(bool android in new[]{true,false}){
                var button=new Button{Text=android?"Android":"Windows",FlatStyle=FlatStyle.Flat,
                    BackColor=android?Color.FromArgb(0,128,89):Color.FromArgb(44,88,172),
                    Bounds=new Rectangle(android?w/20:w*52/100,h/3,w*43/100,h/3),
                    DialogResult=android?DialogResult.OK:DialogResult.Cancel};
                button.FlatAppearance.BorderSize=0;f.Controls.Add(button);
                if(android!=recover){f.AcceptButton=button;f.ActiveControl=button;}
                if(!android)f.CancelButton=button;
            }
            int seconds=5;
            Action update=()=>hint.Text=recover?"Windows · "+seconds:ShellText.T("Автозапуск Android через {0} с",seconds);
            clock.Interval=1000;clock.Tick+=delegate{if(--seconds<=0)f.DialogResult=recover?DialogResult.Cancel:DialogResult.OK;else update();};
            update();clock.Start();return f.ShowDialog()==DialogResult.OK;
        }
    }
    const string ActiveSwitch=@"Local\GalaxySwitchActive";
    internal static bool SwitchDesktop(bool notify=true){
        bool first;
        using(var gate=new EventWaitHandle(false,EventResetMode.AutoReset,ActiveSwitch,out first)){
            return first && SwitchOnce(notify);
        }
    }
    static bool SwitchOnce(bool notify){
        string message=null;
        try{
            if(!Available(Root))throw new InvalidOperationException("Файлы лаунчера недоступны.");
            using(var handoff=new ExplorerHandoff()){
                bool retain=KeepExplorer();
                handoff.Prepare(!retain);
                if(retain)Log("Switch with Windows host retained");
                if(!RunTablet(retain?null:handoff,keepWindows:retain))message="Лаунчер не запустился или завершил работу с ошибкой.";
            }
        }catch(Exception e){
            Log("Switch cancelled "+e.GetType().Name+" "+e.Message);
            message=e is InvalidOperationException ? e.Message : "Не удалось безопасно сменить рабочий стол.";
        }finally{
            Desktop();
        }
        if(message!=null && notify)MessageBox.Show(ShellText.T(message),ShellText.T("Переход в Android"),MessageBoxButtons.OK,MessageBoxIcon.Information,
            MessageBoxDefaultButton.Button1,MessageBoxOptions.DefaultDesktopOnly);
        return message==null;
    }
    static void StopOwnTablet(Process child,string ack){
        if(child.HasExited)return;
        try{File.WriteAllText(ack+".cancel","cancel");}catch(IOException){}
        if(!child.WaitForExit(3500)){
            // This handle refers only to the newly launched Electron child.
            if(!child.HasExited)child.Kill();
            child.WaitForExit(2000);
        }
    }
    // The launcher owns these per-launch flags. It requests the Windows host
    // for packaged Settings, and releases it when the Settings window closes.
    static void WatchDesktop(Process child,string ack,ExplorerHandoff initial,bool keepWindows=false){
        string request=ack+".settings",ready=request+".ready",release=request+".done";
        var owner=initial;
        bool hosting=keepWindows;
        int retrySeconds=10;
        DateTime retry=DateTime.MinValue;
        string heartbeat=ack.Substring(0,ack.Length-".ready".Length)+".heartbeat";
        DateTime lastStamp=DateTime.MinValue;
        var health=Stopwatch.StartNew();
        long lastCheck=0,lastChange=0;
        try{
            if(owner!=null)owner.TakeOver(child);
            while(!child.WaitForExit(300)){
                long elapsed=health.ElapsedMilliseconds;
                // A suspended PC can resume after a long pause. Give Electron time to wake.
                if(elapsed-lastCheck>5000){lastChange=elapsed;lastStamp=DateTime.MinValue;}
                lastCheck=elapsed;
                DateTime stamp=File.GetLastWriteTimeUtc(heartbeat);
                if(stamp!=lastStamp){lastStamp=stamp;lastChange=elapsed;}
                if(elapsed-lastChange>90000){
                    Log("Electron heartbeat timed out; restoring Windows");
                    throw new InvalidOperationException("Лаунчер перестал отвечать. Рабочий стол Windows будет восстановлен.");
                }
                if(File.Exists(request)){
                    hosting=true;
                    File.Delete(request);
                    File.Delete(release);
                    if(owner!=null){owner.Dispose();owner=null;}
                    if(!HasExplorer())Desktop();
                    if(HasExplorer()){
                        Thread.Sleep(300);
                        File.WriteAllText(ready,"ok");
                        Log("Windows host for settings ready");
                    }else hosting=false;
                    retrySeconds=10;
                    retry=DateTime.UtcNow.AddSeconds(2);
                }
                if(!hosting){
                    if(HasExplorer()&&!child.WaitForExit(550)&&HasExplorer()&&!File.Exists(request))
                        throw new InvalidOperationException("Windows повторно запустила Проводник. Возврат на обычный рабочий стол.");
                    continue;
                }
                if(keepWindows||KeepExplorer())continue;
                if(!HasExplorer()){hosting=false;continue;}
                if(!File.Exists(release)||DateTime.UtcNow<retry)continue;
                var next=new ExplorerHandoff();
                try{
                    next.Prepare();
                    next.TakeOver(child,()=>File.Exists(release)&&!File.Exists(request));
                    owner=next;next=null;
                    hosting=false;
                    File.Delete(release);
                    Log("Settings closed, tablet shell restored");
                }catch(Exception e){
                    Log("Settings host retained "+e.GetType().Name);
                    retry=DateTime.UtcNow.AddSeconds(retrySeconds);
                    retrySeconds=Math.Min(120,retrySeconds*2);
                }finally{if(next!=null)next.Dispose();}
            }
        }finally{
            if(owner!=null&&owner!=initial)owner.Dispose();
            foreach(string f in new[]{request,ready,release,heartbeat})try{File.Delete(f);}catch{}
        }
    }
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
    static bool CurrentShell(int expected){
        int pid;
        return expected>0&&GetWindowThreadProcessId(GetShellWindow(),out pid)!=0&&pid==expected;
    }
    // Refresh a tablet whose Windows host is already serving Settings.
    // No ExplorerHandoff here. The usual release path is only enabled after
    // the new child observes a real Settings window and later sees it close.
    static int ResumeHosted(int expected,bool preferences){
        if(!CurrentShell(expected)||!Available(Root))return 4;
        try{
            using(var check=new ExplorerHandoff()){check.Prepare();}
            if(!CurrentShell(expected))return 4;
            Log("Continuing Windows host "+expected);
            RunTablet(null,expected,preferences);
        }catch(Exception e){Log("Hosted refresh cancelled "+e.GetType().Name);}
        finally{Desktop();AndroidTray.Run();}
        return 0;
    }
    static bool RunTablet(ExplorerHandoff handoff=null,int hosted=0,bool preferences=false,bool keepWindows=false){
        keepWindows=keepWindows||Array.IndexOf(Environment.GetCommandLineArgs(),"--test-tablet")>=0;
        if(!Available(Root)){Log("Missing launcher. Falling back.");return false;}
        string token=Guid.NewGuid().ToString("N");
        string ack=Path.Combine(Home,token+".ready");
        var info=new ProcessStartInfo(Exe,(Packaged?"":"\""+Root+"\" ")+"--android-shell --login-shell="+token+
            (hosted==0?"":" --continue-settings"+(preferences?" --restore-preferences":""))){
            UseShellExecute=false,WorkingDirectory=Root};
        using(var child=Process.Start(info)){
            Log("Started tablet "+child.Id);
            try{
                var time=Stopwatch.StartNew();
                while(!child.WaitForExit(160)){
                    bool ready=false;
                    try{ready=File.Exists(ack)&&File.ReadAllText(ack).Trim()==child.Id.ToString();}catch(IOException){}
                    if(ready){
                        Log("Tablet ready "+time.ElapsedMilliseconds+"ms");
                        if(hosted!=0&&(!CurrentShell(hosted)||!File.Exists(ack+".settings"))){
                            Log("Hosted session changed");StopOwnTablet(child,ack);return false;
                        }
                        if(hosted!=0||handoff!=null||!HasExplorer()||keepWindows){
                            try{WatchDesktop(child,ack,handoff,keepWindows);}
                            catch{StopOwnTablet(child,ack);throw;}
                        }else child.WaitForExit();
                        Log("Tablet exited "+child.ExitCode);return child.ExitCode==0;
                    }
                    if(time.ElapsedMilliseconds>30000){
                        Log("Tablet timeout. Returning to Windows.");
                        StopOwnTablet(child,ack);return false;
                    }
                }
                Log("Exited before ready");return false;
            }finally{try{
                File.Delete(ack);File.Delete(ack+".cancel");
                File.Delete(ack.Substring(0,ack.Length-".ready".Length)+".heartbeat");
            }catch{}}
        }
    }
    [STAThread]static int Main(string[] args){
        Directory.CreateDirectory(Home);
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        if(args.Length>0&&args[0]=="--continue-settings"){
            int expected;
            if((args.Length!=2&&args.Length!=3)||!int.TryParse(args[1],out expected)||
                (args.Length==3&&args[2]!="--restore-preferences"))return 4;
            return ResumeHosted(expected,args.Length==3);
        }
        if(args.Length>0&&args[0]=="--check-switch"){
            try{using(var check=new ExplorerHandoff()){check.Prepare(!KeepExplorer());}Log("Check only OK");return 0;}
            catch(Exception e){Log("Check only "+e.Message);return 1;}
        }
        if(args.Length>0&&args[0]=="--verify"){
            bool ok=Available(Root)&&!Available(Path.Combine(Home,"missing-model"))&&File.Exists(Path.Combine(Windows,"explorer.exe"));
            Log("Preflight "+ok);return ok?0:1;
        }
        if(args.Length>0&&args[0]=="--restore")return Restore();
        if(args.Length>0&&args[0]=="--restore-quiet")return Restore(true);
        if(args.Length>0&&args[0]=="--enable"){
            int status;
            try{status=Enable();}catch(Exception ex){Log("Enable "+ex.GetType().Name);status=7;}
            if(status!=0&&status!=3)MessageBox.Show(ShellText.T("Не удалось подтвердить настройку входа. Код {0}. Проверьте доступность диска Z и журнал Galaxy Shell.",status));
            return status;
        }
        if(args.Length>0&&args[0]=="--switch"){
            if(AndroidTray.RequestOpen())return 0;
            EventWaitHandle active;
            if(EventWaitHandle.TryOpenExisting(ActiveSwitch,out active)){active.Dispose();return 0;}
            SwitchDesktop();
            AndroidTray.Run();
            return 0;
        }
        if(args.Length>0&&args[0]=="--choose"){
            if(Available(Root)&&Choose())SwitchDesktop();
            AndroidTray.Run();
            return 0;
        }
        if(args.Length>0&&(args[0]=="--tray"||args[0]=="--panel")){AndroidTray.Run();return 0;}
        if(args.Length>0&&args[0]=="--test-tablet"){
            if(!HasExplorer())return 4;
            return RunTablet()?0:1;
        }
        try{
            bool hadExplorer=HasExplorer();
            Log("Login. Explorer already present="+hadExplorer);
            if(!hadExplorer&&!File.Exists(marker)&&Available(Root)&&Choose(File.Exists(recovery))){
                bool clean=false;
                try{
                    // Use the same host policy here as for a manual switch.
                    bool retain=KeepExplorer();
                    if(retain)Desktop();
                    if(!retain||HasExplorer())clean=RunTablet(keepWindows:retain);
                }finally{
                    try{
                        if(clean)File.Delete(recovery);
                        else File.WriteAllText(recovery,"Windows");
                    }catch(Exception e){Log("Cannot update login recovery "+e.GetType().Name);}
                }
            }
        }catch(Exception e){Log("Recovery "+e.GetType().Name);}
        try{
            Thread.Sleep(350);
            Desktop();
            AndroidTray.Run();
        }catch(Exception e){Log("Windows "+e.GetType().Name);if(!HasExplorer())Process.Start(Path.Combine(Windows,"explorer.exe"));}
        return 0;
    }
}
