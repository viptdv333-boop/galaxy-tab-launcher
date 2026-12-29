const {execFile}=require('node:child_process');
const path=require('node:path');
const run=(install=false)=>new Promise(resolve=>{
  execFile(path.join(__dirname,'../native/ProjectionInfo.exe'),install?['install']:[],{
    windowsHide:true,encoding:'utf8',timeout:install?0:5500
  },(err,out)=>{
    try{resolve(err?null:JSON.parse(out))}catch{resolve(null)}
  });
});
module.exports=function projection(open,call=run){
  let fetching,working=false,installing=false,last=null;
  const status=()=>{
    if(!fetching)fetching=call(false).catch(()=>null).finally(()=>{fetching=null});
    return fetching;
  };
  return async action=>{
    if(!['read','launch','install'].includes(action))return null;
    const write=action!=='read';
    if(write&&(working||installing))return null;
    if(write)working=true;
    try{
      const data=await status();
      if(!data)return null;
      const {appId,...state}=data;
      const registered=state.installed===true&&/^Microsoft\.PPIProjection_cw5n1h2txyewy![\w.-]+$/i.test(appId||'');
      if(state.installed&&!installing)last=null;
      if(write){
        if(state.listen==='DisabledByPolicy'||state.wifi==='MiracastNotSupported')return null;
        if(action==='launch'){
          if(!registered)return null;
          return {opened:!!await open({aumid:appId})};
        }
        if(state.installed!==false||last==='restart'||!['MiracastSupported','MiracastSupportNotOptimized'].includes(state.wifi))return null;
        last=null;installing=true;
        call(true).then(result=>{last=result?.result||'error'}).catch(()=>{last='error'}).finally(()=>{installing=false});
      }
      return {...state,registered,installing,last};
    }finally{if(write)working=false}
  };
};
