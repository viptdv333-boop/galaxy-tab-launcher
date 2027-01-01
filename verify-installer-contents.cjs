const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const assert=require('node:assert/strict');
async function hash(file){
  const h=createHash('sha256');
  for await(const bytes of fs.createReadStream(file))h.update(bytes);
  return h.digest('hex');
}
async function main(){
  const seven=process.argv[2];
  if(!seven||!fs.existsSync(seven))throw Error('Pass the path to 7za.exe');
  for(const [arch,dir] of [['x64','win-unpacked'],['arm64','win-arm64-unpacked']]){
    const source=path.resolve('release',dir);
    const installer=path.resolve('release','Galaxy Tab Launcher Setup '+require('./package.json').version+'-'+arch+'.exe');
    const assets=await fsp.readdir(path.join(source,'resources/app/dist/assets'));
    const files=['Galaxy Tab Launcher.exe','GalaxyShell.exe','resources/app/electron/main.cjs',
      'resources/app/electron/navigation-shape.cjs','resources/app/dist/index.html',
      'resources/app/native/FileOpen.exe','resources/app/electron/file-open.cjs','resources/app/src/fileActions.mjs',
      'resources/app/native/TabletPanel.exe',
      ...assets.filter(n=>/\.(js|css)$/.test(n)).map(n=>'resources/app/dist/assets/'+n)];
    const temp=await fsp.mkdtemp(path.join(os.tmpdir(),'galaxy-installer-check-'));
    try{
      execFileSync(seven,['x','-y','-o'+temp,installer,...files],{windowsHide:true,stdio:'pipe',maxBuffer:8*1024*1024});
      for(const file of files)assert.equal(await hash(path.join(temp,file)),await hash(path.join(source,file)),arch+' '+file);
      assert.equal(await hash(path.join(source,'resources/app/native/TabletPanel.exe')),
        await hash(path.resolve('native/TabletPanel.next.exe')),arch+' compiled panel');
      console.log('Installer contents verified',arch,files.length,'files');
    }finally{await fsp.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:250})}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
