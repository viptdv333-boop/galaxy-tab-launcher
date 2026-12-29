// Fetch the official release in ranges when a proxy buffers full ZIP downloads.
// Verify the assembled archive against the release's published SHA-256.
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {createHash}=require('node:crypto'),{pipeline}=require('node:stream/promises');
const run=promisify(execFile),version=process.argv[2]||'45.8.2';
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid version');
const root=path.join(os.tmpdir(),'galaxy-electron-arm64',version);
const name='electron-v'+version+'-win32-arm64.zip';
const base='https://github.com/electron/electron/releases/download/v'+version+'/';
const curl=args=>run('curl.exe',['-sS','-L','--fail','--retry','2','--max-time','120',...args],{windowsHide:true});
async function main(){
  await fsp.mkdir(root,{recursive:true});
  const sums=path.join(root,'SHASUMS256.txt');
  const zip=path.join(root,name);
  try{
    const expected=(await fsp.readFile(sums,'utf8')).split(/\r?\n/).find(s=>s.endsWith(' '+name)||s.endsWith(' *'+name))?.split(/\s+/)[0];
    const hash=createHash('sha256');
    for await(const bytes of fs.createReadStream(zip))hash.update(bytes);
    if(expected&&hash.digest('hex')===expected){console.log('Verified '+zip);return}
  }catch{}
  await curl(['-o',sums,base+'SHASUMS256.txt']);
  const expected=(await fsp.readFile(sums,'utf8')).split(/\r?\n/).find(s=>s.endsWith(' '+name)||s.endsWith(' *'+name))?.split(/\s+/)[0];
  if(!/^[a-f0-9]{64}$/.test(expected||''))throw Error('Missing checksum');
  // Obtain the exact total from the server's Content-Range header.
  const {stdout}=await curl(['--range','0-0','-D','-','-o','NUL',base+name]);
  const size=Number([...stdout.matchAll(/content-range:\s*bytes \d+-\d+\/(\d+)/gi)].at(-1)?.[1]);
  if(!Number.isSafeInteger(size)||size<1000000)throw Error('Missing range size');
  const chunk=8*1024*1024,count=Math.ceil(size/chunk);
  let next=0;
  const part=i=>path.join(root,'part-'+i);
  await Promise.all(Array.from({length:8},async()=>{
    for(;;){
      const i=next++;if(i>=count)return;
      const start=i*chunk,end=Math.min(size,start+chunk)-1;
      let good=false;
      try{good=(await fsp.stat(part(i))).size===end-start+1}catch{}
      if(!good)await curl(['--range',start+'-'+end,'-o',part(i),base+name]);
      if((await fsp.stat(part(i))).size!==end-start+1)throw Error('Invalid range '+i);
      console.log('Range '+(i+1)+'/'+count);
    }
  }));
  const out=fs.createWriteStream(zip),hash=createHash('sha256');
  for(let i=0;i<count;i++){
    for await(const bytes of fs.createReadStream(part(i))){hash.update(bytes);if(!out.write(bytes))await new Promise(r=>out.once('drain',r))}
  }
  await new Promise((r,j)=>{out.once('error',j);out.end(r)});
  if(hash.digest('hex')!==expected){await fsp.rm(zip,{force:true});throw Error('Checksum mismatch')}
  console.log('Verified '+zip);
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
