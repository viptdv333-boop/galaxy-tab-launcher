const path=require('node:path');
const {spawn}=require('node:child_process');

function available(displays,id){
  const source=displays.find(d=>d.id===id)?.bounds;
  if(!source)return false;
  return displays.some(({id:other,bounds:b})=>other!==id&&
    (b.x>=source.x+source.width||b.x+b.width<=source.x||
     b.y>=source.y+source.height||b.y+b.height<=source.y));
}
function controller(screen,notice,launch=spawn){
  let child=null;
  function stop(){
    if(child&&!child.stdin.destroyed&&!child.stdin.writableEnded)child.stdin.end();
  }
  function toggle(panel){
    if(child){stop();return;}
    if(!available(screen.getAllDisplays(),panel.displayId))return;
    const handle=panel.getNativeWindowHandle().readBigUInt64LE().toString();
    const p=child=launch(path.join(__dirname,'../native/RemotePad.exe'),[handle,String(process.pid)],
      {windowsHide:true,stdio:['pipe','ignore','ignore']});
    const finish=code=>{
      if(p!==child)return;
      child=null;
      if(code)notice(code===3?'Подключите второй экран в режиме расширения':'Не удалось открыть сенсорную панель');
    };
    p.stdin.on('error',()=>{}); // Can close concurrently with a display change.
    p.once('error',()=>finish(1));
    p.once('exit',finish);
  }
  return {stop,toggle};
}
module.exports={available,controller};
