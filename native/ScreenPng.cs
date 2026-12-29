using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Fallback for machines where Windows Graphics Capture cannot open a monitor.
class ScreenPng {
    [DllImport("user32.dll")]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    static int Main(string[] args){
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        int x,y;
        if(args.Length!=2||!Int32.TryParse(args[0],out x)||!Int32.TryParse(args[1],out y))return 1;
        try{
            var pt=new Point(x,y);
            var bounds=Screen.FromPoint(pt).Bounds;
            if(!bounds.Contains(pt))return 2;
            using(var bmp=new Bitmap(bounds.Width,bounds.Height,PixelFormat.Format24bppRgb))
            using(var g=Graphics.FromImage(bmp))
            using(var bytes=new MemoryStream()){
                g.CopyFromScreen(bounds.Location,Point.Empty,bounds.Size,CopyPixelOperation.SourceCopy);
                bmp.Save(bytes,ImageFormat.Png);
                bytes.WriteTo(Console.OpenStandardOutput());
            }
            return 0;
        }catch{return 3;}
    }
}