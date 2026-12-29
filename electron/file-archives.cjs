const fs=require('node:fs'), fsp=fs.promises, path=require('node:path');
const {pipeline}=require('node:stream/promises');
const {randomUUID}=require('node:crypto');
const yazl=require('yazl'),yauzl=require('yauzl');
const limit=2*1024**3, maxEntries=10000;
async function exists(p){
  try{await fsp.lstat(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}
}
async function pack(rows,directory,name,{check,valid}){
  if(!valid(name)||!/\.zip$/i.test(name))throw Object.assign(Error('invalid'),{code:'EINVAL'});
  const target=path.join(directory,name),tmp=path.join(directory,'.archive-'+randomUUID());
  if(await exists(target))throw Object.assign(Error('exists'),{code:'EEXIST'});
  const zip=new yazl.ZipFile(),seen=new Set();let total=0,count=0,created=false;
  async function add(file,entry){
    const st=await check(file);
    if(++count>maxEntries||!entry.split('/').every(valid)||seen.has(entry.toLowerCase()))throw Error('limit');
    seen.add(entry.toLowerCase());
    if(st.isDirectory()){
      zip.addEmptyDirectory(entry);
      for(const item of await fsp.readdir(file,{withFileTypes:true})){
        if(item.isSymbolicLink())throw Error('link');
        await add(path.join(file,item.name),entry+'/'+item.name);
      }
    }else{
      total+=st.size;if(total>limit)throw Error('limit');
      zip.addFile(file,entry);
    }
  }
  try{
    for(const row of rows){
      const rel=path.relative(row.file,directory);
      if(row.type==='folder'&&(!rel||!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('nested');
      await add(row.file,path.basename(row.file));
    }
    const out=fs.createWriteStream(tmp,{flags:'wx'});
    out.once('open',()=>{created=true});
    const writing=pipeline(zip.outputStream,out);
    zip.end();await writing;
    await fsp.copyFile(tmp,target,fs.constants.COPYFILE_EXCL);
    return {ok:true};
  }finally{if(created)await fsp.rm(tmp,{force:true}).catch(()=>{})}
}
async function unpack(row,directory,name,{check,valid}){
  if(!valid(name)||!/(?:\.zip)$/i.test(row.file))throw Error('invalid');
  await check(row.file);
  const target=path.join(directory,name),tmp=path.join(directory,'.extract-'+randomUUID());
  if(await exists(target))throw Object.assign(Error('exists'),{code:'EEXIST'});
  const zip=await new Promise((resolve,reject)=>yauzl.open(row.file,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(e,z)=>e?reject(e):resolve(z)));
  let made=false,total=0,count=0;
  const seen=new Set();
  try{
    await fsp.mkdir(tmp);made=true;
    await new Promise((resolve,reject)=>{
      zip.on('error',reject);zip.on('end',resolve);
      zip.on('entry',entry=>{(async()=>{
        const dir=entry.fileName.endsWith('/');
        const parts=entry.fileName.replace(/\/$/,'').split('/');
        const mode=(entry.externalFileAttributes>>>16)&0xf000;
        if(++count>maxEntries||!parts.every(valid)||mode===0xa000||
          (total+=entry.uncompressedSize)>limit)throw Error('invalid');
        const key=parts.join('/').toLowerCase();
        if(seen.has(key))throw Error('invalid');
        seen.add(key);
        const dest=path.join(tmp,...parts);
        if(dir)await fsp.mkdir(dest,{recursive:true});
        else{
          await fsp.mkdir(path.dirname(dest),{recursive:true});
          const stream=await new Promise((res,rej)=>zip.openReadStream(entry,(e,s)=>e?rej(e):res(s)));
          await pipeline(stream,fs.createWriteStream(dest,{flags:'wx'}));
        }
        zip.readEntry();
      })().catch(reject)});
      zip.readEntry();
    });
    if(await exists(target))throw Object.assign(Error('exists'),{code:'EEXIST'});
    await fsp.rename(tmp,target);made=false;
    return {ok:true};
  }finally{zip.close();if(made)await fsp.rm(tmp,{recursive:true,force:true}).catch(()=>{})}
}
module.exports={pack,unpack};
