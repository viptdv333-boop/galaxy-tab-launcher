'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');
const readline=require('node:readline');

// All native coordinates are physical pixels relative to the selected region.
function region(screen,display,selection){
  const {x,y,w,h}=selection||{x:0,y:0,w:1,h:1};
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>1.000001||y+h>1.000001)return null;
  const bounds=display.bounds,base=screen.dipToScreenPoint({x:bounds.x,y:bounds.y});
  const width=bounds.width*display.scaleFactor,height=bounds.height*display.scaleFactor;
  const left=Math.ceil(x*width),top=Math.ceil(y*height);
  const right=Math.floor((x+w)*width),bottom=Math.floor((y+h)*height);
  if(right<=left||bottom<=top)return null;
  return {x:base.x+left,y:base.y+top,width:right-left,height:bottom-top};
}
function connect(box,onPoints,failed,program=path.join(__dirname,'../native/RecordTouch.exe')){
  const proc=spawn(program,
    ['--video',box.x,box.y,box.width,box.height].map(String),
    {windowsHide:true,stdio:['pipe','pipe','ignore']});
  const lines=readline.createInterface({input:proc.stdout});
  let closed=false,ready=false,batch;
  const pending=new Map();
  const deadline=setTimeout(unavailable,2500);
  function stop(){
    if(closed)return;
    closed=true;clearTimeout(deadline);clearTimeout(batch);pending.clear();
    lines.close();
    proc.stdin.end();
    if(proc.exitCode===null&&proc.pid){
      const guard=setTimeout(()=>{if(proc.exitCode===null)proc.kill()},250);
      guard.unref();
    }
  }
  function unavailable(){if(!closed){stop();failed()}}
  proc.on('error',unavailable);proc.once('exit',unavailable);
  proc.stdin.on('error',unavailable);lines.on('error',unavailable);
  lines.on('line',line=>{
    if(closed)return;
    if(line==='ready'){clearTimeout(deadline);ready=true;return}
    if(!ready||!/^\d+ \d+ \d+$/.test(line))return;
    const [id,x,y]=line.split(' ').map(Number);
    if(x>=box.width||y>=box.height||pending.size>=32)return;
    pending.set(id,{id,x:x/box.width,y:y/box.height});
    if(!batch)batch=setTimeout(()=>{
      batch=null;
      if(!closed)onPoints([...pending.values()]);
      pending.clear();
    },16);
  });
  return stop;
}
module.exports={region,connect};
