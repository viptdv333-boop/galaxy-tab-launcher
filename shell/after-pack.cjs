const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
module.exports=async context=>{
  if(context.electronPlatformName!=='win32')return;
  const next=path.join(context.packager.projectDir,'native','TabletPanel.next.exe');
  const live=path.join(context.appOutDir,'resources','app','native','TabletPanel.exe');
  const bytes=await fs.readFile(next);
  if(bytes.length<48000||bytes[0]!==0x4d||bytes[1]!==0x5a)throw Error('Invalid compiled panel');
  await fs.writeFile(live,bytes);
  const hash=b=>createHash('sha256').update(b).digest('hex');
  if(hash(await fs.readFile(live))!==hash(bytes))throw Error('Panel copy failed');
};
