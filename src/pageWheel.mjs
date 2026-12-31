/** Treat touchpad inertia as one movement, without locking out the next stroke. */
export function createPageWheel({quiet=125,threshold=38}={}){
  let last=-Infinity,turned=-Infinity,total=0,used=false,direction=0;
  let low=Infinity,peak=0;
  return (event,now=event.timeStamp||performance.now())=>{
    if(event.ctrlKey||event.metaKey)return 0;
    const scale=event.deltaMode===1?16:event.deltaMode===2?(globalThis.innerWidth||800):1;
    const raw=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*scale;
    if(!Number.isFinite(raw)||raw===0)return 0;
    const size=Math.abs(raw),sign=Math.sign(raw),gap=now-last;
    last=now;
    // Once the tail has decayed, a fresh acceleration or reversal can be
    // deliberate even when Windows does not send a break between gestures.
    const renewed=used&&now-turned>=180&&(
      (direction!==sign&&size>=8)||
      (low<=peak*.38&&size>=Math.max(10,low*3,peak*.32))
    );
    if(gap>=quiet||gap<0||renewed){
      total=0;used=false;direction=0;low=Infinity;peak=0;
    }
    if(size>peak){peak=size;low=size}
    else low=Math.min(low,size);
    if(used)return 0;
    if(direction&&sign!==direction)total=0;
    direction=sign;
    total+=size;
    if(total<threshold)return 0;
    used=true;turned=now;
    return sign;
  };
}
