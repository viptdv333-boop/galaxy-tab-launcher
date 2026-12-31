// Build with csc /r:System.Windows.Forms.dll /r:System.Drawing.dll verify-login.cs
// Run verify-login.exe shell\GalaxyShell.release.exe
using System;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Diagnostics;

// This thread never connects to the user's input desktop.
class LoginTest {
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,uint rights,IntPtr security);
    [DllImport("user32.dll", SetLastError=true)] static extern bool SetThreadDesktop(IntPtr d);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr d);

    static void Check(MethodInfo chooser,bool recovery,string click,bool expected){
        bool observed=false,correct=false;
        using(var timer=new System.Windows.Forms.Timer()){
            timer.Interval=80;
            timer.Tick+=delegate{
                if(Application.OpenForms.Count==0)return;
                var form=Application.OpenForms[0];
                correct=((Button)form.AcceptButton).Text==(recovery?"Windows":"Android") &&
                    ((Button)form.CancelButton).Text=="Windows";
                observed=true;
                timer.Stop();
                if(click!=null)foreach(Control c in form.Controls)
                    if(c is Button&&c.Text==click)((Button)c).PerformClick();
            };
            timer.Start();
            var elapsed=Stopwatch.StartNew();
            var result=(bool)chooser.Invoke(null,new object[]{recovery});
            if(!observed||!correct||expected!=result||(click==null&&elapsed.ElapsedMilliseconds<4750))
                throw new Exception("Failed "+recovery+" "+click);
            Console.WriteLine("OK "+(recovery?"recovery":"normal")+" "+(click??"timer")+" -> "+(result?"Android":"Windows")+" "+elapsed.ElapsedMilliseconds+"ms");
        }
    }

    static int Main(string[] args){
        var d=CreateDesktop("GalaxyTest"+Guid.NewGuid().ToString("N"),IntPtr.Zero,IntPtr.Zero,0,0x01ff,IntPtr.Zero);
        if(d==IntPtr.Zero)return 2;
        Exception failure=null;
        var thread=new Thread(new ThreadStart(delegate{
            try{
                if(!SetThreadDesktop(d))throw new System.ComponentModel.Win32Exception();
                string host=System.IO.Path.GetFullPath(args[0]);
                var type=Assembly.LoadFile(host).GetType("GalaxyShell",true);
                var choose=type.GetMethod("Choose",BindingFlags.NonPublic|BindingFlags.Static);
                foreach(bool recover in new[]{false,true}){
                    Check(choose,recover,"Windows",false);
                    Check(choose,recover,"Android",true);
                    Check(choose,recover,null,!recover);
                }
            }catch(Exception e){failure=e;}
        }));
        thread.IsBackground=true;
        try{
            thread.Start();
            if(!thread.Join(25000))return 3;
            if(failure!=null){Console.Error.WriteLine(failure);return 1;}
            return 0;
        }finally{CloseDesktop(d);}
    }
}
