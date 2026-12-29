using System;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;

// One validated item at a time. Never replace or merge an existing target.
static class TabletMove {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct FileOp {
        public IntPtr owner;
        public uint operation;
        public string from,to;
        public ushort flags;
        public int aborted;
        public IntPtr mappings,title;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern int SHFileOperation(ref FileOp op);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
    static extern bool MoveFile(string path,string destination);
    delegate uint CopyProgress(long length,long copied,long streamSize,long streamCopied,
        uint stream,uint reason,IntPtr source,IntPtr dest,IntPtr data);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern bool CopyFileEx(string from,string dest,CopyProgress progress,IntPtr data,IntPtr cancel,uint flags);
    static volatile bool cancelled;
    static int CopyWithProgress(string from,string dest){
        // A private stdin channel stays open until the parent cancels or exits.
        // The copy API removes an incomplete destination on PROGRESS_CANCEL.
        var reader=new System.Threading.Thread(delegate(){
            try{Console.ReadLine();}catch{}
            cancelled=true;
        });
        reader.IsBackground=true;
        reader.Start();
        var timer=System.Diagnostics.Stopwatch.StartNew();
        long last=-200;
        CopyProgress update=delegate(long size,long done,long streamSize,long streamCopied,
            uint stream,uint reason,IntPtr source,IntPtr target,IntPtr data){
            if(cancelled)return 1; // PROGRESS_CANCEL
            if(size>0&&done>0&&100.0*done>=size&&timer.ElapsedMilliseconds-last>=150){
                try{Console.WriteLine((int)Math.Min(99,100.0*done/size));}
                catch{return 1;}
                last=timer.ElapsedMilliseconds;
            }
            return 0;
        };
        if(CopyFileEx(from,dest,update,IntPtr.Zero,IntPtr.Zero,1))return 0; // FAIL_IF_EXISTS
        int error=Marshal.GetLastWin32Error();
        if(error==1235&&cancelled)return 4;
        if(error==80||error==183)return 3;
        if(error==112||error==39)return 5;
        return 1;
    }
    static bool Valid(string path){
        return path!=null&&path.Length>2&&path[1]==':'&&path[2]=='\\'&&Path.GetFullPath(path)==path
            &&path.Substring(2).IndexOfAny(new[]{'*','?',':','\0'})<0;
    }
    [StructLayout(LayoutKind.Sequential)] struct Point { public int x,y; }
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint mode);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
    [STAThread] static int Main(string[] args){
        try{
            if(args.Length==3&&args[0]=="hit"){
                SetProcessDpiAwarenessContext(new IntPtr(-4));
                var pt=new Point{x=int.Parse(args[1]),y=int.Parse(args[2])};
                Console.WriteLine(GetAncestor(WindowFromPoint(pt),2).ToInt64());
                return 0;
            }
            if(args.Length!=1)return 2;
            Console.InputEncoding=new UTF8Encoding(false,true);
            string from=Console.ReadLine(),to=Console.ReadLine();
            bool track=args[0]=="copy-progress";
            if(!Valid(from)||!Valid(to)||from.Length==3||Console.ReadLine()!=(track?"start":null))return 2;
            if((File.GetAttributes(from)&FileAttributes.ReparsePoint)!=0)return 2;
            if(args[0]=="rename"){
                if(Path.GetDirectoryName(from)!=Path.GetDirectoryName(to))return 2;
                return MoveFile(from,to)?0:1;
            }
            if(!track&&args[0]!="move"&&args[0]!="copy")return 2;
            if(!Directory.Exists(to)||(File.GetAttributes(to)&FileAttributes.ReparsePoint)!=0)return 2;
            string dest=Path.Combine(to,Path.GetFileName(from));
            if(Directory.Exists(dest)||File.Exists(dest))return 3;
            if(dest.StartsWith(from+"\\",StringComparison.OrdinalIgnoreCase))return 2;
            if(track)return File.Exists(from)?CopyWithProgress(from,dest):2;
            if(args[0]=="move"&&String.Equals(Path.GetPathRoot(from),Path.GetPathRoot(to),StringComparison.OrdinalIgnoreCase))
                return MoveFile(from,dest)?0:1;
            // Use the shell's volume-aware copy engine. Suppress linked HTML
            // companions and let a racing collision get a new name, never replace.
            var op=new FileOp{operation=args[0]=="copy"?2u:1u,from=from+"\0\0",to=to+"\0\0",
                flags=0x4|0x8|0x400|0x2000};
            return SHFileOperation(ref op)==0&&op.aborted==0?0:1;
        }catch{return 1;}
    }
}
