// Track both contacts separately. Never infer a two-finger gesture from
// one moving finger, even if the other is resting on the navigation strip.
export function dockContacts(clock=()=>performance.now()){
  const points=new Map();
  let chord=false,valid=false,lifted=null;
  function release(id){
    points.delete(id);
    if(!points.size){chord=valid=false;lifted=null;}
  }
  return {
    down(e){
      if(e.pointerType!=='touch')return false;
      if(e.isPrimary) {points.clear();chord=valid=false;lifted=null;}
      const now=clock();
      points.set(e.pointerId,{x:e.clientX,y:e.clientY,dx:0,dy:0,t:now});
      if(points.size===2&&!chord){
        const [a,b]=points.values();
        chord=true;
        valid=b.t-a.t<=280&&Math.hypot(a.dx,a.dy)<24&&Math.abs(a.x-b.x)<360;
      }else if(chord)valid=false;
      return chord;
    },
    move(e){
      const p=points.get(e.pointerId);
      if(!p)return false;
      p.dx=e.clientX-p.x;p.dy=p.y-e.clientY;
      return chord;
    },
    cancel(id){if(points.has(id)){valid=false;release(id);}},
    finish(e,open){
      const p=points.get(e.pointerId);
      if(!p)return false;
      this.move(e);
      const handled=chord;
      if(chord&&valid){
        const now=clock();
        const up=t=>t.dy>=36&&t.dy>Math.abs(t.dx)*1.12;
        const [a,b]=points.values();
        if(now-(lifted?.start??a.t)>=1250||!up(p))valid=false;
        else if(lifted){
          valid=false;
          if(now-lifted.at<=160&&Math.abs(p.dx-lifted.dx)<68)open();
        }else if(up(a)&&up(b)){
          valid=false;
          if(Math.abs(a.dx-b.dx)<68)open();
        }else{
          // Wait for the second release if its final move hasn't arrived yet.
          lifted={start:a.t,at:now,dx:p.dx};
        }
      }
      release(e.pointerId);
      return handled;
    }
  };
}
