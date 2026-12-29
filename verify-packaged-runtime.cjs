const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
async function main(){
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'galaxy-smoke-'));
  try{
    const exe=path.resolve(process.argv[2]||'release/win-unpacked','Galaxy Tab Launcher.exe');
    const child=spawn(exe,['--windowed','--smoke-test'],{
      windowsHide:true,env:{...process.env,GALAXY_SMOKE_PROFILE:folder},stdio:'ignore'
    });
    const code=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{child.kill();reject(Error('Packaged startup timed out'))},30000);
      child.once('error',e=>{clearTimeout(timeout);reject(e)});
      child.once('exit',c=>{clearTimeout(timeout);resolve(c)});
    });
    assert.equal(code,0);
    const result=JSON.parse(await fs.readFile(path.join(folder,'result.json'),'utf8'));
    assert.equal(result.bridge,true);
    assert.equal(result.screen,true);
    assert.equal(result.buttons,4);
    console.log('Packaged runtime passed',result);
  }finally{await fs.rm(folder,{recursive:true,force:true,maxRetries:8,retryDelay:300})}
}
main().catch(e=>{console.error(e);process.exitCode=1});
