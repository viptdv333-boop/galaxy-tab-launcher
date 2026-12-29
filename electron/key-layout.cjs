// Only layout preferences survive a keyboard session.
const fs=require('node:fs');
module.exports=file=>{
  const schema={mode:['standard','split','floating'],lang:['ru','en','fr','de','it','mn','es','tr'],numbers:[true,false],size:[1,0,2],auto:[true,false],
    hold:[0,250,450,700],erase:[68,135,40],spaceCursor:[true,false],swipeCursor:[false,true],alternates:[true,false],preview:[false,true]};
  const options={};
  let saved;
  try{saved=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  for(const [name,choices] of Object.entries(schema))options[name]=choices.includes(saved?.[name])?saved[name]:choices[0];
  return (name,value)=>{
    if(name===undefined)return {...options};
    if(typeof name!=='string'||!Object.hasOwn(schema,name)||!schema[name].includes(value))return null;
    const next={...options,[name]:value};
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      fs.renameSync(file+'.tmp',file);
    }catch{return null;}
    options[name]=value;return next;
  };
};
