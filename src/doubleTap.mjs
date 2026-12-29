// Coordinates are CSS pixels, including on high-DPI touch displays.
export function doubleTap(){
  let first,down;
  const near=(a,b,r)=>Math.hypot(a.x-b.clientX,a.y-b.clientY)<=r;
  const reset=()=>{first=down=null};
  function begin(e,page){
    if(down||page==null||e.pointerType!=='touch'||!e.isPrimary||e.button!==0)return reset();
    const second=first&&first.page===page&&e.timeStamp>=first.end&&e.timeStamp-first.end<=320&&near(first,e,32);
    first=null;
    down={page,x:e.clientX,y:e.clientY,start:e.timeStamp,id:e.pointerId,second};
  }
  function move(e){
    if(down&&(e.pointerId!==down.id||!near(down,e,12)))reset();
  }
  function end(e,page){
    move(e);
    const tap=down;
    down=null;
    if(!tap||page!==tap.page||e.timeStamp<tap.start||e.timeStamp-tap.start>200||e.pointerType!=='touch'){
      reset();return false;
    }
    if(tap.second)return true;
    first={...tap,end:e.timeStamp};
    return false;
  }
  return {reset,begin,move,end};
}
