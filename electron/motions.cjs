const fs=require('node:fs');
module.exports=function motions(file,control){
  let enabled=false,busy=false,last=-Infinity;
  try{enabled=JSON.parse(fs.readFileSync(file,'utf8')).doubleTapOff===true}catch{}
  function change(patch){
    if(patch!==undefined){
      if(patch?.key!=='doubleTapOff'||typeof patch.value!=='boolean')return null;
      try{
        fs.writeFileSync(file+'.tmp',JSON.stringify({doubleTapOff:patch.value}));
        fs.renameSync(file+'.tmp',file);
      }catch{return null}
      enabled=patch.value;
    }
    return {doubleTapOff:enabled};
  }
  async function sleepDisplay(win){
    if(!enabled||busy||performance.now()-last<1500||win.isDestroyed()||!win.isFocused())return null;
    busy=true;last=performance.now();
    try{
      const result=await control('Energy.exe','display-off',win.getNativeWindowHandle().readBigUInt64LE().toString());
      return result?.status==='stale'?null:result?.status==='ok';
    }finally{busy=false}
  }
  return {change,sleepDisplay};
};
