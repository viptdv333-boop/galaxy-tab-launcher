/** Convert a wheel burst into a single page turn, including touchpad inertia. */
export function createPageWheel({quiet=420,threshold=38}={}){
  let last=-Infinity,total=0,used=false,direction=0;
  return (event,now=performance.now())=>{
    const scale=event.deltaMode===1?16:event.deltaMode===2?(globalThis.innerWidth||800):1;
    const raw=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*scale;
    if(!Number.isFinite(raw)||raw===0)return 0;
    if(now-last>quiet){total=0;used=false;direction=0;}
    last=now;
    if(used)return 0;
    const sign=Math.sign(raw);
    if(direction&&sign!==direction)total=0;
    direction=sign;
    total+=Math.abs(raw);
    if(total<threshold)return 0;
    used=true;
    return sign;
  };
}
