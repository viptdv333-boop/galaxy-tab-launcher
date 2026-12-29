using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Web.Script.Serialization;
using Windows.Storage.Streams;
using Windows.Foundation;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;

// Only the current snip crosses stdin. Never read the desktop, files or clipboard.
static class ShotText {
  sealed class Row {
    public string text;
    public int x,y,w,h;
    internal int band;
    internal bool primary;
    internal bool Same(Row other) {
      // OCR can skew identical input slightly differently on the two passes.
      int overlap=Math.Min(x+w,other.x+other.w)-Math.Max(x,other.x);
      double dy=Math.Abs((y+h*.5)-(other.y+other.h*.5));
      return dy<.47*Math.Max(h,other.h)&&overlap>.55*Math.Min(w,other.w);
    }
  }
  static int Main(string[] args){
    try{
      int width,height;
      if(args.Length!=3||!int.TryParse(args[0],out width)||!int.TryParse(args[1],out height)||
        width<1||height<1||width>OcrEngine.MaxImageDimension||(long)width*height>32000000)return 2;
      var languages=OcrEngine.AvailableRecognizerLanguages.GroupBy(l=>l.LanguageTag.Split('-')[0])
        .Select(g=>g.First()).ToArray();
      var chosen=args[2]=="auto" ? languages.FirstOrDefault(l=>l.LanguageTag.StartsWith("ru"))??languages.FirstOrDefault()
        : languages.FirstOrDefault(l=>String.Equals(l.LanguageTag,args[2],StringComparison.OrdinalIgnoreCase));
      if(chosen==null)return 3;
      var engine=OcrEngine.TryCreateFromLanguage(chosen);
      if(engine==null)return 3;
      var all=new List<Row>();
      byte[] data=new byte[width*height*4];
      using(var input=Console.OpenStandardInput()){
        for(int done=0;done<data.Length;){
          int read=input.Read(data,done,data.Length-done);
          if(read<=0)return 4;
          done+=read;
        }
      }
      // Keep bands reasonably close to page proportions, including long
      // portrait captures. Retain both estimates near each seam, then merge.
      int pad=128,band=Math.Min(Math.Max(768,Math.Min(2400,width*3/2)),(int)OcrEngine.MaxImageDimension-pad*2);
      if(band<=0)return 5;
      for(int start=0;start<height;start+=band){
        int end=Math.Min(height,start+band);
        int top=Math.Max(0,start-pad),bottom=Math.Min(height,end+pad);
        using(var bmp=new SoftwareBitmap(BitmapPixelFormat.Bgra8,width,bottom-top,BitmapAlphaMode.Ignore)){
          using(var writer=new DataWriter()){
            var slice=data;
            if(top!=0||bottom!=height){
              slice=new byte[(bottom-top)*width*4];
              System.Buffer.BlockCopy(data,top*width*4,slice,0,slice.Length);
            }
            writer.WriteBytes(slice);
            bmp.CopyFromBuffer(writer.DetachBuffer());
          }
          var op=engine.RecognizeAsync(bmp);
          while(op.Status==AsyncStatus.Started)System.Threading.Thread.Sleep(15);
          var result=op.GetResults();
          double angle=(result.TextAngle??0)*Math.PI/180.0;
          double sin=Math.Sin(angle),cos=Math.Cos(angle),cx=width*.5,cy=(bottom-top)*.5;
          foreach(var line in result.Lines){
            if(line.Words.Count==0||String.IsNullOrWhiteSpace(line.Text))continue;
            var boxes=line.Words.Select(w=>w.BoundingRect).ToArray();
            double left=boxes.Min(b=>b.X),right=boxes.Max(b=>b.X+b.Width);
            double upper=boxes.Min(b=>b.Y),lower=boxes.Max(b=>b.Y+b.Height);
            double dx=(left+right)*.5-cx,dy=(upper+lower)*.5-cy;
            double px=cx+dx*cos-dy*sin,py=top+cy+dy*cos+dx*sin;
            double rx=(Math.Abs(cos)*(right-left)+Math.Abs(sin)*(lower-upper))*.5;
            double ry=(Math.Abs(cos)*(lower-upper)+Math.Abs(sin)*(right-left))*.5;
            if(py<start-pad*.5||py>=end+pad*.5)continue;
            int x=Math.Max(0,(int)Math.Floor(px-rx)),y=Math.Max(0,(int)Math.Floor(py-ry));
            var row=new Row{text=line.Text.Trim(),x=x,y=y,band=start,primary=py>=start&&py<end,
              w=Math.Min(width,(int)Math.Ceiling(px+rx))-x,h=Math.Min(height,(int)Math.Ceiling(py+ry))-y};
            if(row.w<1||row.h<1)continue;
            int duplicate=start>0&&py<start+pad?
              all.FindLastIndex(r=>r.band==start-band&&row.Same(r)):-1;
            if(duplicate<0)all.Add(row);
            else if(!all[duplicate].primary&&row.primary)all[duplicate]=row;
          }
        }
      }
      var json=new JavaScriptSerializer{MaxJsonLength=4194304}.Serialize(new{
        language=chosen.LanguageTag,languages=languages.Select(l=>l.LanguageTag).ToArray(),lines=all.OrderBy(r=>r.y).ThenBy(r=>r.x).ToArray()
      });
      byte[] output=Encoding.UTF8.GetBytes(json);
      using(var stream=Console.OpenStandardOutput())stream.Write(output,0,output.Length);
      return 0;
    }catch{return 6;}
  }
}
