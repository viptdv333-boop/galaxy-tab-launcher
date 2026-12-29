using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Globalization;

// Hold the effect only while the shell owns the pipe. Never replace a third-party transform.
static class Comfort {
  [DllImport("Magnification.dll")] static extern bool MagInitialize();
  [DllImport("Magnification.dll")] static extern bool MagUninitialize();
  [DllImport("Magnification.dll")] static extern bool MagGetFullscreenColorEffect([Out] float[] matrix);
  [DllImport("Magnification.dll")] static extern bool MagSetFullscreenColorEffect([In] float[] matrix);
  static float[] Read(){var m=new float[25];return MagGetFullscreenColorEffect(m)?m:null;}
  static bool Same(float[] a,float[] b){
    if(a==null||b==null)return false;
    for(int i=0;i<25;i++)if(Math.Abs(a[i]-b[i])>0.00001f)return false;
    return true;
  }
  static float[] Matrix(int level,bool enhanced){
    float l=level/100f;
    float contrast=enhanced?0.92f:1f;
    float[] gains={1f,1f-l*.23f,1f-l*.56f};
    var m=new float[25];
    for(int k=0;k<3;k++){
      m[6*k]=gains[k]*contrast;
      m[20+k]=(1-contrast)*.29f*gains[k];
    }
    m[18]=1f;m[24]=1f;
    return m;
  }
  static float[] owned=null;
  static bool Apply(float[] next){
    var from=owned;
    if(!Same(Read(),from))return false;
    if(Same(from,next))return true;
    for(int n=1;n<=8;n++){
      var step=new float[25];
      for(int i=0;i<25;i++)step[i]=n==8?next[i]:from[i]+(next[i]-from[i])*n/8f;
      if(!Same(Read(),owned)||!MagSetFullscreenColorEffect(step))return false;
      owned=step;
      if(n!=8)Thread.Sleep(12);
    }
    return Same(Read(),next);
  }
  static int Main(string[] args){
    if(!MagInitialize())return 2;
    var neutral=Matrix(0,false);
    try{
      var prior=Read();
      if(prior==null)return 3;
      if(args.Length==1&&args[0]=="read"){
        Console.WriteLine(Same(prior,neutral)?"neutral":"adjusted");return 0;
      }
      if(args.Length!=0)return 4;
      if(!Same(prior,neutral)){Console.WriteLine("occupied");return 5;}
      owned=prior;
      string line;
      while((line=Console.ReadLine())!=null){
        int code;
        if(!Int32.TryParse(line,NumberStyles.None,CultureInfo.InvariantCulture,out code)||code>201)return 6;
        if(!Apply(Matrix(code/2,code%2==1))){Console.WriteLine("conflict");return 7;}
        Console.WriteLine("ok");
        if(code==0)return 0;
      }
      return 0;
    }finally{
      if(owned!=null&&!Same(owned,neutral)&&Same(Read(),owned))MagSetFullscreenColorEffect(neutral);
      MagUninitialize();
    }
  }
}
