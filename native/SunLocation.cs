using System;
using Windows.Foundation;
using System.Web.Script.Serialization;
using Windows.Devices.Geolocation;

// Called once, only by the "Определить местоположение" action in Display settings.
class SunLocation {
  static string Approximate(double latitude, double longitude) {
    return new JavaScriptSerializer().Serialize(new {
      lat=Math.Round(latitude,1),lon=Math.Round(longitude,1)
    });
  }
  static int Main(string[] args) {
    if(args.Length!=1)return 2;
    if(args[0]=="test") {
      Console.WriteLine(Approximate(10.21851,-21.5736));
      return 0;
    }
    if(args[0]!="once")return 2;
    try {
      var locator=new Geolocator {DesiredAccuracy=PositionAccuracy.Default};
      var op=locator.GetGeopositionAsync(TimeSpan.FromMinutes(15),TimeSpan.FromSeconds(10));
      while(op.Status==AsyncStatus.Started)System.Threading.Thread.Sleep(45);
      var coordinate=op.GetResults().Coordinate.Point.Position;
      Console.WriteLine(Approximate(coordinate.Latitude,coordinate.Longitude));
      return 0;
    } catch {return 1;}
  }
}
