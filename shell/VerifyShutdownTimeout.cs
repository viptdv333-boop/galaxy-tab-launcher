// No Restart Manager calls and no desktop changes. Compile with ExplorerHandoff.cs.
using System;
using System.Threading;
internal static class GalaxyShell {
    internal static void Log(string message){Console.WriteLine(message);}
    static int Main(){
        int calls=0;
        if(ExplorerHandoff.RequestShutdown(()=>0,()=>Interlocked.Increment(ref calls),30)!=0)return 1;
        Thread.Sleep(80);
        if(calls!=0)return 2;
        using(var received=new ManualResetEvent(false)){
            int result=ExplorerHandoff.RequestShutdown(()=>received.WaitOne(3000)?1223:351,()=>{
                received.Set();Thread.Sleep(60);Interlocked.Increment(ref calls);
            },40);
            if(result!=1223||calls!=1)return 3;
        }
        try{
            ExplorerHandoff.RequestShutdown(()=>{throw new InvalidOperationException();},()=>Interlocked.Increment(ref calls),30);
            return 4;
        }catch(InvalidOperationException){}
        Thread.Sleep(80);
        if(calls!=1)return 5;
        Console.WriteLine("OK immediate completion, cooperative cancellation, callback drain and exceptions");
        return 0;
    }
}
