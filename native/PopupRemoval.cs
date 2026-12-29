using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

partial class TabletPanel {
  // A target belongs to the current drag only. The popup tray keeps pointer
  // capture throughout and is never replaced with a new input surface.
  sealed class RemoveBubble:PopupControl {
    internal bool hot;
    internal RemoveBubble(){AccessibleName="Убрать свёрнутое окно";}
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x20;return cp;}
    }
    internal void Display(Rectangle area,double dpi){
      scale=dpi;light=lightPopup;hot=false;BackColor=Surface;
      int w=U(150),h=U(54);
      Locate(new Rectangle(area.Left+(area.Width-w)/2,area.Bottom-h-U(22),w,h),true);
      Invalidate();
    }
    internal void Hover(Point point){
      int radius=Height/2;
      int x=Limit(point.X,Left+radius,Right-radius)-point.X,y=Top+radius-point.Y;
      bool inside=(double)x*x+(double)y*y<=(double)radius*radius;
      if(inside==hot)return;
      hot=inside;BackColor=hot?Color.FromArgb(210,51,66):Surface;Invalidate();
    }
    protected override void Gesture(int phase,Point pt){}
    protected override void OnPaint(PaintEventArgs e){
      var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
      g.ScaleTransform((float)scale,(float)scale);
      var ink=hot?Color.White:Ink;
      using(var pen=new Pen(ink,2.3f))
      using(var brush=new SolidBrush(ink))
      using(var font=new Font("Segoe UI",16,FontStyle.Bold,GraphicsUnit.Pixel))
      using(var fmt=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
        pen.StartCap=pen.EndCap=LineCap.Round;
        g.DrawLine(pen,30,20,44,34);g.DrawLine(pen,30,34,44,20);
        g.DrawString("Убрать",font,brush,new RectangleF(50,0,82,53),fmt);
      }
    }
  }
  // Keep the expanded tray's input surface and remaining icons stationary.
  // Only the selected icon follows the captured finger.
  sealed class LiftedBubble:PopupControl {
    protected override CreateParams CreateParams{
      get{var cp=base.CreateParams;cp.ExStyle|=0x20;return cp;}
    }
    internal void Follow(Popup p,Point at,int size,double dpi){
      scale=dpi;light=lightPopup;item=p;BackColor=Surface;
      Locate(new Rectangle(at,new Size(size,size)),true);
    }
    protected override void Gesture(int phase,Point pt){}
    protected override void OnPaint(PaintEventArgs e){
      if(!System.Threading.Monitor.TryEnter(modeGate))return;
      try{
        if(item==null||item.icon==null)return;
        e.Graphics.InterpolationMode=InterpolationMode.HighQualityBicubic;
        e.Graphics.DrawImage(item.icon,U(10),U(10),U(38),U(38));
      }finally{System.Threading.Monitor.Exit(modeGate);}
    }
  }
  sealed partial class IconTray {
    protected override void WndProc(ref Message m){
      // This control implements its own hold instead of a context click.
      if(m.Msg==0x02cc){m.Result=new IntPtr(1);return;}
      base.WndProc(ref m);
    }
    internal RemoveBubble removal;
    internal LiftedBubble preview;
    int downTick;
    bool shifting,singleDrag,traveled;
    bool Removable(){
      Popup active;
      return pressed!=null&&pressed.side==0&&pressed.parked&&
        popups.TryGetValue(pressed.hwnd,out active)&&active==pressed&&
        pressed.Alive()&&IsIconic(pressed.hwnd)&&IsWindowEnabled(pressed.hwnd);
    }
    bool ShowingTarget{get{return removal!=null&&removal.OnScreen;}}
    void CheckHold(){
      // Moving immediately always repositions the bubble. A collapsed
      // stack must first be opened to select one specific application.
      if(shifting||ShowingTarget||pressed==null||(!expanded&&list.Count>1)||
        unchecked(Environment.TickCount-downTick)<360||!Removable())return;
      if(removal==null)removal=new RemoveBubble();
      traveled=false;removal.Display(work,scale);
    }
    void RestoreTray(){
      if(!singleDrag){Location=initial.Location;return;}
      preview.Release();singleDrag=false;Invalidate();
    }
    void CancelGesture(){
      if(finger!=-1||singleDrag)RestoreTray();
      if(removal!=null)removal.Conceal();
      finger=-1;pressed=null;shifting=false;
    }
    internal void Suspend(){
      CancelGesture();expanded=false;page=0;Conceal();
    }
    void TrackDrag(int phase,Point pt){
      shifting=true;deadline=DateTime.UtcNow.AddSeconds(6);
      bool target=ShowingTarget;
      if(target){
        if(!Removable()){CancelGesture();return;}
        // A user may have left the bubble at the bottom. A slight
        // movement on top of the target must not close that window.
        traveled=traveled||Math.Abs(pt.X-start.X)>=U(24)||Math.Abs(pt.Y-start.Y)>=U(24);
        if(traveled)removal.Hover(pt);
      }
      if(target&&expanded&&!singleDrag){
        singleDrag=true;
        if(preview==null)preview=new LiftedBubble();
        Invalidate();
      }
      int w=singleDrag?U(58):Width;
      int x=singleDrag?pt.X-U(29):initial.X+pt.X-start.X;
      int y=singleDrag?pt.Y-U(29):initial.Y+pt.Y-start.Y;
      if(target&&removal.hot){
        x=removal.Left+(removal.Width-w)/2;y=removal.Top-Height-U(6);
      }
      var at=new Point(Limit(x,work.Left+U(12),work.Right-w-U(12)),
        Limit(y,work.Top+U(38),work.Bottom-Height-U(12)));
      if(singleDrag)preview.Follow(pressed,at,w,scale);else Location=at;
      if(phase!=2)return;
      bool close=target&&removal.hot&&Removable();
      if(target)removal.Conceal();
      if(singleDrag||close)RestoreTray();
      shifting=false;
      if(close){
        // Explicitly dragging a bubble to Remove requests close. Leave the item
        // in the inventory until Windows confirms disappearance.
        PostClose(pressed.hwnd,0x10,IntPtr.Zero,IntPtr.Zero);
      }
      pressed=null;
    }
    protected override void Dispose(bool disposing){
      if(disposing&&removal!=null){removal.Dispose();removal=null;}
      if(disposing&&preview!=null){preview.Dispose();preview=null;}
      base.Dispose(disposing);
    }
  }
}
