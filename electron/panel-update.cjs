// Replace only a specifically staged build. The normal build output
// (TabletPanel.next.exe) is never installed merely because it exists.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
function digest(file){
  const st=fs.lstatSync(file);
  if(!st.isFile()||st.size<48000||st.size>8388608)throw Error('Invalid panel file');
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function install(dir,log){
  const manifest=path.join(dir,'TabletPanel.pending.json');
  if(!fs.existsSync(manifest))return;
  const next=path.join(dir,'TabletPanel.staged'),live=path.join(dir,'TabletPanel.exe');
  try{
    const {from,to}=JSON.parse(fs.readFileSync(manifest,'utf8'));
    const current=digest(live);
    if(current!==to){
      if(current!==from||digest(next)!==to){log('panel update skipped: build mismatch');return}
      fs.renameSync(next,live);
      log('panel update installed');
    }
    fs.unlinkSync(manifest);
  }catch(err){log('panel update deferred '+(err.code||'invalid file'))}
}
module.exports=install;
