using System;
using System.IO;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// Operate on Shell namespace items, never delete a physical $R file separately
// from its metadata. stdin contains only keys from a previous enumeration.
static class TabletBin {
    [ComImport, Guid("947AAB5F-0A5C-4C13-B4D6-4BF7836FC9F8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFileOperation {
        void Advise(); void Unadvise(); void SetOperationFlags(uint flags);
        void SetProgressMessage(); void SetProgressDialog(); void SetProperties(); void SetOwnerWindow();
        void ApplyPropertiesToItem(); void ApplyPropertiesToItems(); void RenameItem(); void RenameItems();
        void MoveItem(); void MoveItems(); void CopyItem(); void CopyItems();
        void DeleteItem(IntPtr item,IntPtr sink);
        void DeleteItems(); void NewItem(); void PerformOperations();
        void GetAnyOperationsAborted([MarshalAs(UnmanagedType.Bool)] out bool aborted);
    }
    [DllImport("shell32.dll",PreserveSig=false)]
    static extern void SHGetIDListFromObject([MarshalAs(UnmanagedType.IUnknown)]object item,out IntPtr pidl);
    [DllImport("shell32.dll",PreserveSig=false)]
    static extern void SHCreateItemFromIDList(IntPtr pidl,ref Guid iid,out IntPtr item);
    static bool Delete(object item){
        IntPtr pidl=IntPtr.Zero;
        IntPtr shellItem=IntPtr.Zero;
        var op=(IFileOperation)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("3AD05575-8857-4850-9277-11B85BDB8E09")));
        try{
            SHGetIDListFromObject(item,out pidl);
            Guid iid=new Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE");
            SHCreateItemFromIDList(pidl,ref iid,out shellItem);
            op.SetOperationFlags(0x4|0x10|0x400|0x2000|0x100000); // no UI, no linked companions, fail on error
            op.DeleteItem(shellItem,IntPtr.Zero);
            op.PerformOperations();
            bool aborted;
            op.GetAnyOperationsAborted(out aborted);
            return !aborted;
        }finally{
            if(pidl!=IntPtr.Zero)Marshal.FreeCoTaskMem(pidl);
            if(shellItem!=IntPtr.Zero)Marshal.Release(shellItem);
            Marshal.ReleaseComObject(op);
        }
    }
    static string Key(string input){
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(input))).Replace("-","");
    }
    static bool Absent(string file){
        try{File.GetAttributes(file);return false;}
        catch(FileNotFoundException){return true;}
        catch(DirectoryNotFoundException){return true;}
    }
    sealed class Entry {
        public string key,name,parent;
        public bool folder;
        public long time,size;
    }
    static Entry Describe(dynamic item,out string source){
        source=item.Path as string;
        if(source==null||!Regex.IsMatch(source,@"^[A-Za-z]:\\\$Recycle\.Bin\\S-[\d-]+\\\$R[^\\]+$",RegexOptions.IgnoreCase))return null;
        var attrs=File.GetAttributes(source);
        var name=item.ExtendedProperty("System.FileName") as string;
        var parent=item.ExtendedProperty("System.Recycle.DeletedFrom") as string;
        object deleted=item.ExtendedProperty("System.Recycle.DateDeleted");
        if(String.IsNullOrEmpty(name)||String.IsNullOrEmpty(parent)||name!=Path.GetFileName(name)||
           name=="."||name==".."||name.IndexOfAny(Path.GetInvalidFileNameChars())>=0||
           !Regex.IsMatch(parent,@"^[A-Za-z]:\\")||Path.GetFullPath(parent)!=parent||!(deleted is DateTime))return null;
        // Shell Automation returns a UTC wall clock with Kind=Unspecified.
        var t=DateTime.SpecifyKind((DateTime)deleted,DateTimeKind.Utc);
        long size=Convert.ToInt64((object)item.ExtendedProperty("System.Size"));
        string key=Key(String.Join("\n",source,parent,name,t.Ticks.ToString(),size.ToString(),File.GetCreationTimeUtc(source).Ticks.ToString(),File.GetLastWriteTimeUtc(source).Ticks.ToString()));
        return new Entry{key=key,name=name,parent=parent,folder=(attrs&FileAttributes.Directory)!=0,
            size=size,time=(long)(t-new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc)).TotalMilliseconds};
    }
    static string Apply(string action,object value,Entry row){
        dynamic item=value;
        string source;
        Entry verified=Describe(value,out source);
        if(verified==null||row.key!=verified.key)return "missing";
        bool restore=action=="restore";
        string dest=Path.Combine(row.parent,row.name);
        if(restore){
            if(!Directory.Exists(row.parent))return "parent";
            if(!Absent(dest))return "exists";
            item.InvokeVerb("undelete");
        }else if(!Delete(value))return "denied";
        for(int i=0;i<60;i++){
            if(Absent(source)&&(!restore||!Absent(dest)))return "ok";
            System.Threading.Thread.Sleep(50);
        }
        return "unavailable";
    }
    [STAThread] static int Main(string[] args){
        try{
            Console.OutputEncoding=new UTF8Encoding(false);
            if(args.Length!=1)return 2;
            string action=args[0];
            bool list=action=="list";
            if(!list&&action!="restore"&&action!="purge")return 2;
            var requested=new Dictionary<string,string>();
            if(!list){
                string id;
                while((id=Console.ReadLine())!=null){
                    if(!Regex.IsMatch(id,"^[0-9A-F]{64}$")||requested.Count>=50000)return 2;
                    requested.Add(id,"missing");
                }
                if(requested.Count==0)return 2;
            }
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
            dynamic folder=shell.NameSpace(10);
            dynamic items=folder.Items();
            var rows=new List<Entry>();
            int skipped=0;
            int count=items.Count;
            // Enumerate backwards so removing a selected item cannot shift the
            // unvisited part. Unrecognised items are never acted on.
            for(int n=count-1;n>=0;n--){
                object item=items.Item(n);
                try{
                    string src;
                    Entry row=Describe(item,out src);
                    if(row==null){skipped++;continue;}
                    if(list)rows.Add(row);
                    else if(requested.ContainsKey(row.key)){
                        try{requested[row.key]=Apply(action,item,row);}
                        catch{requested[row.key]="denied";}
                    }
                }catch{skipped++;}
                finally{if(item!=null)Marshal.ReleaseComObject(item);}
            }
            var serializer=new JavaScriptSerializer{MaxJsonLength=32*1024*1024};
            Console.Write(serializer.Serialize(new {rows,skipped,requested}));
            return 0;
        }catch{return 1;}
    }
}
