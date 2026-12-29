const fs=require('node:fs');
const choices={auto:[true,false],apps:[true,false],seconds:[3,2,5,10]};
module.exports=function taskbar(file,apply){
  let prefs={},writing=false;
  try{prefs=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch{}
  const current=Object.fromEntries(Object.entries(choices).map(([k,list])=>[k,list.includes(prefs[k])?prefs[k]:list[0]]));
  const read=()=>({...current});
  async function change(patch){
    if(patch===undefined)return read();
    const {key,value}=patch||{};
    if(writing||typeof key!=='string'||!Object.hasOwn(choices,key)||!choices[key].includes(value))return null;
    if(value===current[key])return read();
    writing=true;
    const next={...current,[key]:value};
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      if(!await apply(next,read()))return null;
      fs.renameSync(file+'.tmp',file);
      Object.assign(current,next);
      return read();
    }catch{
      try{await apply(read(),next)}catch{}
      return null;
    }finally{writing=false}
  }
  return {read,change};
};
