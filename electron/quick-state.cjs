// One shared operation for desktop and shade, no delayed toggle replay.
module.exports=(run,activate)=>{
  let reading,writing,system;
  function read(){
    if(writing)return system?writing.then(()=>read()):writing;
    if(!reading){
      const current=run(['read']).finally(()=>{if(reading===current)reading=null});
      reading=current;
    }
    return reading;
  }
  async function press(op,target,win){
    const handle=win.getNativeWindowHandle().readBigUInt64LE().toString();
    const args=['action',op,target,handle];
    const first=await run(args);
    // A cold sign-in may not have created the Windows flyout yet. Retry only
    // when the control was absent and no action could have been sent.
    if(first?.status!=='missing'||!activate||win.isDestroyed()||!win.isFocused())return first;
    return activate(win,()=>run(args));
  }
  return (op,value,win)=>{
    if(op==='read')return read();
    if(['saver','orientation','airplane'].includes(op)){
      if(!win||![true,false,'toggle'].includes(value)||writing||win.isDestroyed()||!win.isFocused())return null;
      reading=null;
      system=true;
      writing=press(op,value==='toggle'?'toggle':value?'1':'0',win).finally(()=>{writing=null});
      return writing;
    }
    if(op!=='hotspot'||![true,false,'confirmed-off'].includes(value)||writing)return null;
    reading=null;
    system=false;
    writing=run(['hotspot',value==='confirmed-off'?value:value?'1':'0']).finally(()=>{writing=null});
    return writing;
  };
};
