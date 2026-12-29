using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

// Local read-only snapshots. Never collect command lines or window titles.
static class DeviceCare {
  [StructLayout(LayoutKind.Sequential)]
  struct Ram {public uint size,load;public ulong total,free,pageTotal,pageFree,virtualTotal,virtualFree,extended;}
  [StructLayout(LayoutKind.Sequential)]
  struct Counters {
    public uint size,faults;
    public UIntPtr peakWS,ws,peakPaged,paged,peakNonPaged,nonPaged,page,peakPage,privateUsage,privateWS;
    public ulong shared;
  }
  [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref Ram data);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access,bool inherit,int id);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("psapi.dll")] static extern bool GetProcessMemoryInfo(IntPtr h,ref Counters data,uint size);
  [DllImport("kernel32.dll")] static extern uint SetErrorMode(uint mode);
  static Ram Status(){
    var data=new Ram{size=(uint)Marshal.SizeOf(typeof(Ram))};
    if(!GlobalMemoryStatusEx(ref data))throw new Exception();
    return data;
  }
  static bool Local(DriveInfo d){
    return (d.DriveType==DriveType.Fixed||d.DriveType==DriveType.Removable)&&d.IsReady;
  }
  static object Summary(){
    var data=Status();
    var disks=new List<object>();
    string system=Path.GetPathRoot(Environment.SystemDirectory);
    foreach(var d in DriveInfo.GetDrives()){
      try{
        if(!Local(d))continue;
        disks.Add(new{root=d.Name,label=d.VolumeLabel,format=d.DriveFormat,system=d.Name==system,
          removable=d.DriveType==DriveType.Removable,total=d.TotalSize,free=d.TotalFreeSpace,available=d.AvailableFreeSpace});
      }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    return new{status="ok",data.total,data.free,disks};
  }
  class Item {public int id;public string name;public ulong bytes;}
  static object Memory(){
    var data=Status();
    var list=new List<Item>();
    int session=Process.GetCurrentProcess().SessionId, own=Process.GetCurrentProcess().Id,skipped=0;
    foreach(var p in Process.GetProcesses()){
      using(p)try{
        if(p.Id==own||p.SessionId!=session)continue;
        var h=OpenProcess(0x1000,false,p.Id);
        if(h==IntPtr.Zero){skipped++;continue;}
        try{
          var c=new Counters{size=(uint)Marshal.SizeOf(typeof(Counters))};
          if(!GetProcessMemoryInfo(h,ref c,c.size)){skipped++;continue;}
          ulong bytes=c.privateWS.ToUInt64();
          if(bytes>0&&bytes<=c.ws.ToUInt64())list.Add(new Item{id=p.Id,name=p.ProcessName,bytes=bytes});
        }finally{CloseHandle(h);}
      }catch(Exception){skipped++;}
    }
    var groups=list.GroupBy(p=>p.name,StringComparer.OrdinalIgnoreCase)
      .Select(g=>new{name=g.Key,bytes=g.Sum(p=>(long)p.bytes),items=g.OrderByDescending(p=>p.bytes).Select(p=>new{p.id,p.bytes})})
      .OrderByDescending(g=>g.bytes);
    return new{status="ok",data.total,data.free,groups,skipped};
  }
  class FileRow {public string name;public long bytes;public int kind;}
  class Bucket {public int count;public long bytes;}
  static int Category(string ext){
    switch(ext.ToLowerInvariant()){
      case ".jpg":case ".jpeg":case ".png":case ".gif":case ".bmp":case ".heic":case ".avif":case ".webp":case ".dng":case ".tiff":case ".svg":return 0;
      case ".mov":case ".mp4":case ".mkv":case ".avi":case ".wmv":case ".m4v":case ".webm":case ".mpeg":return 1;
      case ".mp3":case ".wav":case ".aac":case ".wma":case ".flac":case ".ogg":case ".m4a":case ".opus":return 2;
      case ".pdf":case ".doc":case ".docx":case ".rtf":case ".txt":case ".xlsx":case ".xls":case ".ppt":case ".pptx":case ".odt":case ".epub":case ".csv":return 3;
      case ".zip":case ".7z":case ".rar":case ".gz":case ".tar":case ".iso":case ".cab":return 4;
      case ".gguf":case ".safetensors":case ".ckpt":case ".onnx":return 5;
      default:return 6;
    }
  }
  static bool Ignore(FileAttributes a){
    return ((uint)a&0x441400u)!=0||(a&FileAttributes.System)!=0;
  }
  static object Folder(string path){
    var root=new DirectoryInfo(path);
    if(!Path.IsPathRooted(path)||path.Length<3||path[1]!=':'||!root.Exists||!Local(new DriveInfo(root.Root.FullName)))throw new IOException();
    for(var dir=root;dir.Parent!=null;dir=dir.Parent)if(Ignore(dir.Attributes))throw new IOException();
    var pending=new Stack<DirectoryInfo>();
    var large=new List<FileRow>();
    var stats=Enumerable.Range(0,7).Select(n=>new Bucket()).ToArray();
    int skipped=0,files=0,entries=0;
    long total=0,cutoff=0;
    bool partial=false;
    var watch=Stopwatch.StartNew();
    pending.Push(root);
    while(pending.Count>0&&!partial){
      var dir=pending.Pop();
      try{
        if(dir.Parent!=null&&Ignore(dir.Attributes)){skipped++;continue;}
        foreach(var item in dir.EnumerateFileSystemInfos()){
          if(++entries>400000||watch.ElapsedMilliseconds>20000){partial=true;break;}
          try{
            if(Ignore(item.Attributes)){skipped++;continue;}
            if(item is DirectoryInfo){pending.Push((DirectoryInfo)item);continue;}
            var file=(FileInfo)item;
            long bytes=file.Length;
            int kind=Category(file.Extension);
            files++;total+=bytes;stats[kind].bytes+=bytes;stats[kind].count++;
            if(bytes>cutoff){
              large.Add(new FileRow{name=file.FullName,bytes=bytes,kind=kind});
              if(large.Count>=200){
                large=large.OrderByDescending(row=>row.bytes).Take(100).ToList();
                cutoff=large.Last().bytes;
              }
            }
          }catch(IOException){skipped++;}catch(UnauthorizedAccessException){skipped++;}
        }
      }catch(IOException){skipped++;}catch(UnauthorizedAccessException){skipped++;}
    }
    return new{status="ok",path=root.FullName,partial,files,total,skipped,stats,large=large.OrderByDescending(row=>row.bytes).Take(100)};
  }
  static void Main(string[] args){
    SetErrorMode(1);
    Console.OutputEncoding=new UTF8Encoding(false);
    try{
      object result;
      if(args.Length==1&&args[0]=="summary")result=Summary();
      else if(args.Length==1&&args[0]=="memory")result=Memory();
      else if(args.Length==2&&args[0]=="folder")result=Folder(args[1]);
      else throw new Exception();
      Console.WriteLine(new JavaScriptSerializer().Serialize(result));
    }catch{Console.WriteLine("{\"status\":\"unavailable\"}");}
  }
}
