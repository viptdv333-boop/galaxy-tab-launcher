using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32;

internal static class PrivacyUsage {
    static long? Time(RegistryKey key,string field){
        var raw=key.GetValue(field);
        if(!(raw is long))return null;
        long t=(long)raw;
        if(t==0)return 0;
        if(t<116444736000000000L||t>DateTime.UtcNow.ToFileTimeUtc())return null;
        return (t-116444736000000000L)/10000;
    }
    static bool Collect(RegistryKey root,List<object> rows,bool desktop){
        if(root==null)return false;
        bool complete=true;
        foreach(string id in root.GetSubKeyNames()){
            if(!desktop&&id=="NonPackaged")continue;
            try{
                using(var key=root.OpenSubKey(id)){
                    if(key==null){complete=false;continue;}
                    var grant=ConsentStatus.Read(key);
                    long? start=Time(key,"LastUsedTimeStart"),stop=Time(key,"LastUsedTimeStop");
                    bool prompt=Object.Equals(key.GetValue("Value"),"Prompt");
                    if(!(start>0)&&!grant.HasValue&&!prompt)continue;
                    rows.Add(new {desktop,id,grant,prompt,start,stop});
                }
            }catch{complete=false;}
        }
        return complete;
    }
    static object Read(string cap){
        var device=ConsentStatus.Device(cap);
        var rows=new List<object>();
        bool? apps=null,classic=null;
        bool partial=false;
        try{
            using(var user=Registry.CurrentUser.OpenSubKey(ConsentStatus.Root+cap)){
                apps=ConsentStatus.Read(user);
                partial=!Collect(user,rows,false);
                using(var desktop=user==null?null:user.OpenSubKey("NonPackaged")){
                    classic=ConsentStatus.Read(desktop);
                    if(desktop!=null&&!Collect(desktop,rows,true))partial=true;
                }
            }
        }catch{partial=true;}
        return new {device,apps,classic,partial,rows};
    }
    public static int Main(string[] args){
        if(args.Length<1||args[0]!="read")return 1;
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        Console.WriteLine(new JavaScriptSerializer().Serialize(new {
            location=Read("location"),webcam=Read("webcam"),microphone=Read("microphone")
        }));
        return 0;
    }
}
