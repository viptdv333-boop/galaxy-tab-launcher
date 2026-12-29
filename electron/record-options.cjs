const fs=require('node:fs/promises');
const path=require('node:path');
const valid=folder=>typeof folder==='string'&&path.isAbsolute(folder)&&!folder.includes('\0');
module.exports=function options(dir,defaultFolder,select){
  const file=path.join(dir,'screen-recordings.json');
  const qualities=new Set([480,720,1080]);
  function normalize(data){
    const folder=valid(data?.folder)?data.folder:defaultFolder;
    return {quality:qualities.has(data?.quality)?data.quality:1080,folder,custom:folder!==defaultFolder};
  }
  async function read(){
    try{return normalize(JSON.parse(await fs.readFile(file,'utf8')))}
    catch{return normalize()}
  }
  async function change(key,value){
    const next=await read();
    if(key==='quality'&&qualities.has(value))next.quality=value;
    else if(key==='folder'&&value==='reset')next.folder=defaultFolder;
    else if(key==='folder'&&value==='choose'){
      const selected=await select(next.folder);
      if(!selected)return next;
      if(!valid(selected)||!(await fs.stat(selected)).isDirectory())return false;
      next.folder=selected;
    }else return false;
    const result=normalize(next);
    await fs.mkdir(dir,{recursive:true});
    await fs.writeFile(file+'.tmp',JSON.stringify(result));
    await fs.rename(file+'.tmp',file);
    return result;
  }
  return {read,change};
};
