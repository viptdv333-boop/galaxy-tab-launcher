const path=require('node:path').win32;
const {spawn}=require('node:child_process');
const {textFile}=require('./file-types.cjs');
const {canRunAs}=require('../src/fileActions.mjs');

function launch(tool,file){
  return new Promise(resolve=>{
    const exe=path.join(process.env.SystemRoot,'System32',tool);
    const child=spawn(exe,[file],{stdio:'ignore',detached:true,shell:false});
    child.once('error',()=>resolve(false));
    child.once('spawn',()=>{child.unref();resolve(true)});
  });
}
function execute(mode,file){
  return new Promise(resolve=>{
    const helper=path.join(__dirname,'../native/FileOpen.exe');
    const child=spawn(helper,[mode,file],{stdio:'ignore',shell:false,timeout:120000});
    child.once('error',()=>resolve(-1));
    child.once('exit',code=>resolve(code??-1));
  });
}

// Only the service can resolve file names. The renderer selects a fixed action.
module.exports=async function openFile(file,mode='open',invoke=execute,start=launch){
  if(mode==='notepad')return start('notepad.exe',file);
  if(mode==='open-with')return start('OpenWith.exe',file);
  if(mode!=='open'&&!(mode==='runas'&&canRunAs(file)))return false;
  const code=await invoke(mode,file);
  if(code===0)return true;
  // Do not retry a declined elevation, a policy denial or a failed program
  // as an ordinary open. The picker is only for unassociated file types.
  if(mode==='open'&&code===1155){
    if(textFile(file)&&await start('notepad.exe',file))return true;
    return start('OpenWith.exe',file);
  }
  const reason=({2:'missing',3:'missing',5:'denied',1223:'cancelled',1260:'denied'})[code]||'unavailable';
  throw Object.assign(new Error(reason),{fileError:reason});
};
