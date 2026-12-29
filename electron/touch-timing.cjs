const fs=require('node:fs');
const {validTiming,timingDefaults}=require('../src/touchTiming.mjs');
module.exports=function timing(file,notify){
  let prefs=timingDefaults;
  try{
    const value=JSON.parse(fs.readFileSync(file,'utf8'));
    if(validTiming(value))prefs=value;
  }catch{}
  const read=()=>({hold:prefs.hold,custom:prefs.custom,feedback:prefs.feedback});
  function change(patch){
    if(patch===undefined)return read();
    const {key,value}=patch||{};
    if(!['hold','custom','feedback'].includes(key))return null;
    const next={...read(),[key]:value};
    if(key==='custom')next.hold='custom';
    if(!validTiming(next))return null;
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      fs.renameSync(file+'.tmp',file);
    }catch{return null}
    prefs=next;
    notify(read());
    return read();
  }
  return {read,change};
};
