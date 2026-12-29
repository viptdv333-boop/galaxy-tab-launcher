using System.Windows.Forms;
class Sleep {
  static int Main(string[] args){
    if(args.Length!=1||args[0]!="suspend")return 2;
    return Application.SetSuspendState(PowerState.Suspend,false,false)?0:1;
  }
}
