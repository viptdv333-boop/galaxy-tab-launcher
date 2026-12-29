using System;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

internal static class AccessOptions {
    [StructLayout(LayoutKind.Sequential)]
    struct KeyFlags {public uint size,flags;}
    [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
    static extern bool Contact(uint action,uint size,ref uint value,uint persist);
    [DllImport("user32.dll",EntryPoint="SystemParametersInfoW")]
    static extern bool Keys(uint action,uint size,ref KeyFlags value,uint persist);
    const uint SaveAndNotify=3;
    static int Read(string key) {
        if(key=="contact"){
            uint value=0;
            return Contact(0x2018,0,ref value,0)&&value<=2?(int)value:-1;
        }
        KeyFlags cfg=new KeyFlags{size=8};
        if(!Keys(key=="sticky"?0x003AU:0x0034U,8,ref cfg,0)||(cfg.flags&2)==0)return -1;
        return (int)(cfg.flags&1);
    }
    static string Write(string key,int before,int after) {
        if((key!="contact"&&key!="sticky"&&key!="toggle")||before==after||
           before<0||after<0||Math.Max(before,after)>(key=="contact"?2:1))return "invalid";
        if(key=="contact"){
            if(Read(key)!=before)return "stale";
            uint value=(uint)after;
            if(!Contact(0x2019,0,ref value,SaveAndNotify))return "denied";
        }else{
            bool sticky=key=="sticky";
            KeyFlags cfg=new KeyFlags{size=8};
            if(!Keys(sticky?0x003AU:0x0034U,8,ref cfg,0)||(cfg.flags&2)==0)return "unavailable";
            if((cfg.flags&1)!=before)return "stale";
            cfg.flags=(cfg.flags&~1U)|(uint)after;
            if(!Keys(sticky?0x003BU:0x0035U,8,ref cfg,SaveAndNotify))return "denied";
        }
        return Read(key)==after?"ready":"verify";
    }
    static void Main(string[] args) {
        string status="ready";
        if(args.Length>0&&args[0]!="read"){
            var pair=args.Length==2?args[1].Split(','):new string[0];
            int before,after;
            status=pair.Length==2&&int.TryParse(pair[0],out before)&&int.TryParse(pair[1],out after)
                ?Write(args[0],before,after):"invalid";
        }
        Console.WriteLine(new JavaScriptSerializer().Serialize(new {
            status,contact=Read("contact"),sticky=Read("sticky"),toggle=Read("toggle")
        }));
    }
}
