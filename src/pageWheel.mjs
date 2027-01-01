/** Treat touchpad inertia as one movement, without locking out the next stroke. */
export function createPageWheel({quiet=125,threshold=38}={}){
  let last=-Infinity,turned=-Infinity,total=0,used=false,direction=0;
  let low=Infinity,peak=0,previous=Infinity,candidate=0,dense=0;
  return (event,now=event.timeStamp||performance.now())=>{
    if(event.ctrlKey||event.metaKey)return 0;
    const scale=event.deltaMode===1?16:event.deltaMode===2?(globalThis.innerWidth||800):1;
    const raw=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*scale;
    if(!Number.isFinite(raw)||raw===0)return 0;
    const size=Math.abs(raw),sign=Math.sign(raw),gap=now-last;
    last=now;
    // Windows can merge a long inertial tail into a single large event.
    // Chromium may then deliver it at normal frame cadence. Require a
    // sustained trough and a second impulse before turning again.
    // Allow an extra frame stall only for continuous, high-rate input.
    // Separate mouse notches still use the normal quiet period.
    const idle=gap<0||gap>=(dense>=6?Math.max(quiet,180):quiet);
    const active=used&&!idle&&now-turned>=180;
    const reverse=active&&sign!==direction&&size>=8;
    const renewed=active&&sign===direction&&candidate>0&&gap<=75&&
      size>=Math.max(8,candidate*.25,low*2,peak*.2);
    if(idle||reverse||renewed){
      total=renewed?candidate:0;
      peak=total;previous=total||Infinity;low=Infinity;
      used=false;direction=0;
    }
    dense=used&&gap<=40?Math.min(6,dense+1):0;
    candidate=0;
    if(active&&used&&sign===direction&&low<=peak*.38&&size>=Math.max(10,low*3,peak*.32)){
      candidate=size;
      return 0;
    }
    if(size>peak){peak=size;low=size}
    else low=Math.min(low,Math.max(previous,size));
    previous=size;
    if(used)return 0;
    if(direction&&sign!==direction)total=0;
    direction=sign;
    total+=size;
    if(total<threshold)return 0;
    used=true;turned=now;
    return sign;
  };
}
