const path=require('node:path');
const fs=require('node:fs/promises');
const defaults={toolbar:true,hideBars:false,original:true,format:'png'};
const options=(key,value)=>Object.hasOwn(defaults,key)&&(key==='format'?value==='jpg'||value==='png':typeof value==='boolean');
const validDir=dir=>typeof dir==='string'&&path.isAbsolute(dir)&&!dir.includes('\0');
module.exports=function screenshotSettings(profile,pictures,choose){
  const file=path.join(profile,'screenshots.json'),folder=path.join(pictures,'Screenshots');
  async function read(){
    const result={...defaults,folder,custom:false};
    try{
      const raw=JSON.parse(await fs.readFile(file,'utf8'));
      for(const key of Object.keys(defaults))if(options(key,raw[key]))result[key]=raw[key];
      if(raw.custom===true&&validDir(raw.folder)&&raw.folder!==folder){
        result.folder=raw.folder;result.custom=true;
      }
    }catch{}
    return result;
  }
  let writing=false;
  async function change(patch){
    if(patch===undefined||patch===null)return read();
    if(writing||!patch||typeof patch.key!=='string')return false;
    writing=true;
    try{
      const {key,value}=patch;
      const next=await read();
      if(options(key,value))next[key]=value;
      else if(key==='folder'&&value==='reset'){
        next.folder=folder;next.custom=false;
      }else if(key==='folder'&&value==='choose'&&choose){
        // Only the process owning the native picker can supply a target path.
        const dir=await choose(next.folder);
        if(!dir)return next;
        if(!validDir(dir)||!(await fs.stat(dir)).isDirectory())return false;
        next.folder=dir;next.custom=dir!==folder;
      }else return false;
      await fs.writeFile(file+'.tmp',JSON.stringify(next));
      await fs.rename(file+'.tmp',file);
      return next;
    }catch{return false}finally{writing=false}
  }
  return {change,read};
};
