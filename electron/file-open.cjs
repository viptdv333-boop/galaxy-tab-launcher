const path=require('node:path').win32;
const {homeType,textFile}=require('./file-types.cjs');

// The service resolves an opaque row or desktop token before calling us.
// Never turn a renderer-supplied string into a command or a handler path.
function launch(tool,file){
  return new Promise(resolve=>{
    const exe=path.join(process.env.SystemRoot,'System32',tool);
    const child=require('node:child_process').spawn(exe,[file],{stdio:'ignore',detached:true,shell:false});
    child.once('error',()=>resolve(false));
    child.once('spawn',()=>{child.unref();resolve(true)});
  });
}
module.exports=async function openFile(shell,file,mode='open',start=launch){
  if(mode==='notepad')return start('notepad.exe',file);
  if(mode==='open-with')return start('OpenWith.exe',file);
  if(mode!=='open')return false;
  if(textFile(file)){
    if(await start('notepad.exe',file))return true;
  }else if(homeType(file)){
    try{if(!(await shell.openPath(file)))return true}catch{}
  }
  return start('OpenWith.exe',file);
};
