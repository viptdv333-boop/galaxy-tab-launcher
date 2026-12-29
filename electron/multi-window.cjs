const fs=require('node:fs');
module.exports=function preferences(file){
  let options={split:true,fullSplit:false,corner:true,cornerSize:3,header:true,headerMenu:true,gestures:false,sideBack:true,sensitivity:2};
  const valid=(key,value)=>Object.hasOwn(options,key)&&(key==='cornerSize'?[1,2,3,4,5].includes(value):key==='sensitivity'?[1,2,3,4].includes(value):typeof value==='boolean');
  try{
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    for(const k of Object.keys(options))if(valid(k,saved?.[k]))options[k]=saved[k];
  }catch{}
  return {
    read:()=>({...options}),
    backEnabled:()=>options.gestures||options.sideBack,
    back:()=> 'navback:'+((options.gestures||options.sideBack)?options.sensitivity:0),
    fullSplit:()=> 'fullsplit:'+Number(options.fullSplit),
    sides:()=>options.split?'multisides:1':'multisides:0',
    header:()=>options.header?'multiheader:1':'multiheader:0',
    menu:()=>options.headerMenu?'multimenu:1':'multimenu:0',
    command:()=>options.corner?'multicorner:1'+(options.cornerSize===3?'':':'+options.cornerSize):'multicorner:0',
    set(key,value){
      if(!valid(key,value))return false;
      const next={...options,[key]:value};
      try{
        fs.writeFileSync(file+'.tmp',JSON.stringify(next));
        fs.renameSync(file+'.tmp',file);
      }catch{return false;}
      options=next;
      return true;
    }
  };
};
