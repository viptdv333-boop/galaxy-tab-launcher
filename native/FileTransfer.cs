using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Text;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;

static class FileTransfer {
    static DataObject AsCopy(string[] paths){
        var list=new StringCollection();list.AddRange(paths);
        var data=new DataObject();
        data.SetFileDropList(list);
        data.SetData("Preferred DropEffect",new MemoryStream(BitConverter.GetBytes(1)));
        return data;
    }
    [STAThread] static int Main(string[] args){
        if(args.Length!=1)return 1;
        try{
            Console.InputEncoding=new UTF8Encoding(false,true);
            var items=new List<string>();
            string entry;
            while((entry=Console.ReadLine())!=null){
                if(items.Count>=48||entry.Length<3||entry.Length>32767||entry[1]!=':'||entry[2]!='\\'||
                    Path.GetFullPath(entry)!=entry||(File.GetAttributes(entry)&FileAttributes.ReparsePoint)!=0)return 1;
                items.Add(entry);
            }
            if(items.Count==0)return 1;
            string[] paths=items.ToArray();
            if(args[0]=="copy"){
                System.Windows.Forms.Clipboard.SetDataObject(AsCopy(paths),true,5,65);
                return 0;
            }
            if(args[0]=="share")return ShareShot.ShowItems(paths,false);
            if(args[0]=="--check"){
                // In-memory only. Leave the Windows clipboard and share UI untouched.
                var actual=AsCopy(paths).GetFileDropList();
                if(actual.Count!=paths.Length)return 3;
                for(int i=0;i<paths.Length;i++)if(actual[i]!=paths[i])return 3;
                var package=new DataPackage();
                ShareShot.Fill(package,ShareShot.LoadFiles(paths),false);
                var view=package.GetView();
                if(!view.Contains(StandardDataFormats.StorageItems))return 4;
                var job=view.GetStorageItemsAsync();
                while(job.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(10);
                var files=job.GetResults();
                if(files.Count!=paths.Length)return 4;
                for(int i=0;i<paths.Length;i++)if(files[i].Path!=paths[i])return 4;
                return 0;
            }
        }catch{return 2;}
        return 1;
    }
}
