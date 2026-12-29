// Accessed serially by the tablet-files service. Keep paths out of renderer storage.
const fs=require('node:fs/promises'),path=require('node:path').win32;
module.exports=function starStore({file,secure}){
  let state;
  async function read(){
    if(state)return state;
    let blob;
    try{blob=await fs.readFile(file)}
    catch(e){if(e.code==='ENOENT')return state=new Map();throw e}
    const data=JSON.parse((await secure.decryptStringAsync(blob)).result);
    if(data?.version!==1||!Array.isArray(data.rows))throw Error('stars');
    state=new Map(data.rows.map(row=>[row.file.toLowerCase(),row]));
    return state;
  }
  async function write(next){
    const blob=await secure.encryptStringAsync(JSON.stringify({version:1,rows:[...next.values()]}));
    const temp=file+'.tmp';
    await fs.writeFile(temp,blob);
    await fs.rename(temp,file);
    state=next;
  }
  async function set(rows,on){
    const next=new Map(await read());
    for(const {file,type} of rows){
      const key=file.toLowerCase();
      if(on)next.set(key,{file,type});else next.delete(key);
    }
    await write(next);
  }
  // Follow a file or a whole subtree when its parent is renamed/moved.
  async function relocate(changes){
    const next=new Map(await read());
    let changed=false;
    for(const {from,to} of changes){
      const before=from.toLowerCase();
      for(const [key,item] of [...next]){
        if(key!==before&&!key.startsWith(before+'\\'))continue;
        changed=true;next.delete(key);
        if(to){
          const file=path.join(to,path.relative(from,item.file));
          next.set(file.toLowerCase(),{...item,file});
        }
      }
    }
    if(changed)await write(next);
  }
  return {read,set,relocate};
};
