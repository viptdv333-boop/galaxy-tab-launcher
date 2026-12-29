using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;
using Windows.Storage;

[ComImport,Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShareInterop {
    IntPtr GetForWindow(IntPtr window,ref Guid iid);
    void ShowShareUIForWindow(IntPtr window);
}
class ShareShot : Form {
    DataTransferManager manager;
    IStorageItem[] files;
    Timer timer=new Timer{Interval=8000};
    bool requested;
    readonly string[] paths;
    readonly bool screenshot;
    ShareShot(string[] p,bool shot){
        paths=p;screenshot=shot;ShowInTaskbar=false;FormBorderStyle=FormBorderStyle.None;Opacity=0.01;
        StartPosition=FormStartPosition.CenterScreen;Width=2;Height=2;Text=shot?"Поделиться снимком":"Поделиться";
        timer.Tick+=delegate{Close();};
    }
    protected override void OnShown(EventArgs e){
        base.OnShown(e);
        try{
            files=LoadFiles(paths);
            var api=(IShareInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager));
            var id=new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");
            var ptr=api.GetForWindow(Handle,ref id);
            try{manager=(DataTransferManager)Marshal.GetObjectForIUnknown(ptr);}finally{Marshal.Release(ptr);}
            manager.DataRequested+=Provide;
            manager.TargetApplicationChosen+=delegate{BeginInvoke(new Action(Close));};
            timer.Start();api.ShowShareUIForWindow(Handle);
        }catch{Close();}
    }
    internal static IStorageItem[] LoadFiles(string[] paths){
        var result=new IStorageItem[paths.Length];
        for(int i=0;i<paths.Length;i++){
            var job=StorageFile.GetFileFromPathAsync(paths[i]);
            while(job.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(10);
            result[i]=job.GetResults();
        }
        return result;
    }
    internal static void Fill(DataPackage data,IStorageItem[] items,bool shot){
        data.Properties.Title=shot?"Снимок экрана":items.Length==1?items[0].Name:"Файлы · "+items.Length;
        data.SetStorageItems(items,true);
    }
    void Provide(DataTransferManager sender,DataRequestedEventArgs args){
        Fill(args.Request.Data,files,screenshot);
        requested=true;timer.Interval=90000;
        Console.WriteLine("ready");Console.Out.Flush();
    }
    [STAThread]static int Main(string[] args){
        if(args.Length!=1)return 1;
        return ShowItems(args,true);
    }
    internal static int ShowItems(string[] paths,bool shot){
        using(var form=new ShareShot(paths,shot)){Application.Run(form);return form.requested?0:2;}
    }
}