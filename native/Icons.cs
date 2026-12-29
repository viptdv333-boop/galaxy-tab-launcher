using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
class Icons {
  [StructLayout(LayoutKind.Sequential)]
  struct SizePx { public int width,height; }
  [ComImport,Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface Factory { [PreserveSig] int GetImage(SizePx size, uint flags, out IntPtr bitmap); }
  [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
  static extern int SHCreateItemFromParsingName(string file,IntPtr ctx,ref Guid iid,out Factory obj);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  static string Extract(string path) {
    Guid iid=typeof(Factory).GUID;
    Factory f;
    if(SHCreateItemFromParsingName(path,IntPtr.Zero,ref iid,out f)!=0)return null;
    IntPtr handle=IntPtr.Zero;
    try {
      if(f.GetImage(new SizePx{width=128,height=128},4,out handle)!=0)return null;
      using(var bmp=Image.FromHbitmap(handle))
      using(var buffer=new MemoryStream()){
        var rect=new Rectangle(0,0,bmp.Width,bmp.Height);
        var bits=bmp.LockBits(rect,ImageLockMode.ReadOnly,PixelFormat.Format32bppRgb);
        try{
          using(var argb=new Bitmap(bmp.Width,bmp.Height,bits.Stride,PixelFormat.Format32bppArgb,bits.Scan0))
            argb.Save(buffer,ImageFormat.Png);
        }finally{bmp.UnlockBits(bits);}
        return Convert.ToBase64String(buffer.ToArray());
      }
    }finally{ if(handle!=IntPtr.Zero)DeleteObject(handle);Marshal.ReleaseComObject(f); }
  }
  [STAThread] static void Main(){
    Console.InputEncoding=new System.Text.UTF8Encoding(false);
    var files=new JavaScriptSerializer().Deserialize<string[]>(Console.In.ReadToEnd());
    foreach(string file in files){
      try{Console.WriteLine(Extract(file)??"");}catch{Console.WriteLine("");}
    }
  }
}
