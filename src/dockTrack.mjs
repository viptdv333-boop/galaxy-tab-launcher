// Only a row that overflows needs a separate pan gesture. Decide once for
// each finger so reaching the end cannot turn a scroll into a rearrangement.
export function dockTrack(button,delay){
  const row=button.closest('.shortcuts');
  if(!row)return;
  const start=row.scrollLeft;
  let frame,step=0,previous,mode;
  const overflow=()=>row.scrollWidth>row.clientWidth+1;
  const stop=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=null;step=0;
  };
  function pan(dx,dy,elapsed){
    if(!mode&&Math.max(Math.abs(dx),Math.abs(dy))>10)
      mode=elapsed<delay&&Math.abs(dx)>Math.abs(dy)&&overflow()?'pan':'drag';
    if(mode!=='pan')return false;
    row.scrollLeft=start-dx;
    return true;
  }
  function edge(px,py,update){
    stop();
    if(!overflow())return;
    const r=row.getBoundingClientRect();
    if(py<r.top||py>r.bottom||px<r.left||px>r.right)return;
    const band=Math.min(22,r.width*.18);
    step=px<r.left+band?-1:px>r.right-band?1:0;
    if(!step)return;
    previous=performance.now();
    function tick(now){
      if(!row.isConnected||!button.isConnected)return;
      const old=row.scrollLeft;
      row.scrollLeft+=step*Math.max(1,Math.min(12,(now-previous)*.26));
      previous=now;
      update(row.scrollLeft===old);
      if(step&&old!==row.scrollLeft)frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  // In gaps, insert between neighbors. Only dwelling on an actual icon
  // may merge apps into a folder. Returning to the source cancels the move.
  function target(px,py){
    const hit=document.elementFromPoint(px,py);
    if(!hit||!row.contains(hit))return {};
    const direct=hit.closest('[data-favorite]');
    if(direct)return direct===button||direct.disabled?{}:{dest:direct,merge:true};
    if(hit.closest('button'))return {};
    const items=[...row.querySelectorAll('[data-favorite]:enabled')];
    const from=items.indexOf(button);
    if(from<0)return {};
    let index=items.findIndex(el=>{
      const r=el.getBoundingClientRect();
      return px<r.left+r.width/2;
    });
    if(index<0)index=items.length;
    if(index>from)index--;
    return index===from?{}:{dest:items[index]};
  }
  return {pan,edge,target,stop};
}
