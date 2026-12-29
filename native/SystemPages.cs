using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Security.Principal;
using System.Runtime.InteropServices;
using Microsoft.Win32;

static class SystemPages {
    [StructLayout(LayoutKind.Sequential)]
    struct Account24 {
        public int online, flags;
        public IntPtr provider, principal, sid;
    }
    [DllImport("netapi32.dll",CharSet=CharSet.Unicode)]
    static extern int NetUserGetInfo(string server,string user,int level,out IntPtr info);
    [DllImport("netapi32.dll")]
    static extern int NetApiBufferFree(IntPtr ptr);
    static string AccountType(WindowsIdentity identity){
        if(!String.Equals(Environment.UserDomainName,Environment.MachineName,StringComparison.OrdinalIgnoreCase))
            return "managed";
        IntPtr info;
        if(NetUserGetInfo(null,Environment.UserName,24,out info)!=0)return null;
        try{
            var row=(Account24)Marshal.PtrToStructure(info,typeof(Account24));
            if(row.sid!=IntPtr.Zero&&!identity.User.Equals(new SecurityIdentifier(row.sid)))return null;
            if(row.online==0)return "local";
            return String.Equals(Marshal.PtrToStringUni(row.provider),"MicrosoftAccount",StringComparison.OrdinalIgnoreCase)?"microsoft":"online";
        }finally{NetApiBufferFree(info);}
    }
    static object Account(){
        using(var identity=WindowsIdentity.GetCurrent()){
            string kind=null;
            try{kind=AccountType(identity);}catch{}
            return new {name=Environment.UserName,kind,computer=Environment.MachineName};
        }
    }
    static dynamic Create(string id){return Activator.CreateInstance(Type.GetTypeFromProgID("Microsoft.Update."+id,true));}
    static long? Time(DateTime date){
        if(date.Year<2000)return null;
        return (DateTime.SpecifyKind(date,DateTimeKind.Utc).Ticks-621355968000000000L)/10000;
    }
    static object Item(dynamic entry){
        return new {title=(string)entry.Title,time=Time((DateTime)entry.Date),
            op=(int)entry.Operation,result=(int)entry.ResultCode,code=((int)entry.HResult).ToString("X8")};
    }
    static object Version(){
        using(var key=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion")){
            return new {version=key.GetValue("DisplayVersion"),build=key.GetValue("CurrentBuildNumber"),revision=key.GetValue("UBR"),edition=key.GetValue("EditionID")};
        }
    }
    static object Status(){
        long? last=null,installed=null;
        bool? restart=null;
        int? count=null;
        object latest=null,version=null;
        try{version=Version();}catch{}
        try{restart=(bool)Create("SystemInfo").RebootRequired;}catch{}
        try{
            dynamic auto=Create("AutoUpdate").Results;
            last=Time((DateTime)auto.LastSearchSuccessDate);
            installed=Time((DateTime)auto.LastInstallationSuccessDate);
        }catch{}
        try{
            dynamic search=Create("Session").CreateUpdateSearcher();
            int total=search.GetTotalHistoryCount();
            count=total;
            for(int pos=0;pos<total&&latest==null;pos+=32){
                dynamic items=search.QueryHistory(pos,Math.Min(total-pos,32));
                for(int i=0;i<(int)items.Count;i++){
                    dynamic e=items[i];
                    if((int)e.Operation==1&&(int)e.ResultCode==2){latest=Item(e);break;}
                }
            }
        }catch{}
        return new {version,restart,last,installed,latest,count};
    }
    static object History(){
        dynamic search=Create("Session").CreateUpdateSearcher();
        int total=search.GetTotalHistoryCount();
        var rows=new List<object>();
        for(int pos=0;pos<total;pos+=250){
            dynamic entries=search.QueryHistory(pos,Math.Min(250,total-pos));
            for(int i=0;i<(int)entries.Count;i++)rows.Add(Item(entries[i]));
        }
        return new {rows,partial=rows.Count!=total||total!=(int)search.GetTotalHistoryCount()};
    }
    static object Scan(bool online){
        dynamic session=Create("Session");
        session.ClientApplicationID="Tablet Launcher";
        dynamic search=session.CreateUpdateSearcher();
        search.Online=online;
        dynamic result=search.Search("IsInstalled=0 and IsHidden=0");
        var items=new List<object>();
        dynamic updates=result.Updates;
        for(int i=0;i<(int)updates.Count;i++){
            dynamic item=updates[i];
            items.Add(new {title=(string)item.Title,downloaded=(bool)item.IsDownloaded,
                optional=(bool)item.BrowseOnly,bytes=(double)item.MaxDownloadSize});
        }
        return new {online,items,result=(int)result.ResultCode};
    }
    public static int Main(string[] args){
        if(args.Length<1)return 1;
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        object result;
        try{
            switch(args[0]){
                case "account":result=Account();break;
                case "status":result=Status();break;
                case "history":result=History();break;
                case "cached":result=Scan(false);break;
                case "scan":result=Scan(true);break;
                default:return 1;
            }
        }catch(Exception e){result=new {error=e.HResult.ToString("X8")};}
        Console.WriteLine(new JavaScriptSerializer{MaxJsonLength=16777216}.Serialize(result));
        return 0;
    }
}
