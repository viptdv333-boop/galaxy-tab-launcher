const {loaded}=require('./package-launch.cjs');
const settings='windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel';

function findSettings(rows){
  return rows?.find(w=>loaded(w)&&(
    /\\systemsettings\.exe$/i.test(w.file||'')||
    w.appId?.toLowerCase()===settings||
    (!w.appId&&/^(параметры|настройки|settings)(\s|$)/i.test(w.title||'')&&/\\applicationframehost\.exe$/i.test(w.file||''))
  ));
}

// Explorer can acknowledge ms-settings: while the app is still suspended.
// Activate its registered package at most once before releasing the host.
// Never focus an empty frame left by a previous shell session.
async function launchSettings(uri,{open,activate,read,sleep}){
  if(!uri.startsWith('ms-settings:'))throw Error('Expected a Settings URI');
  let failure;
  const send=()=>{
    failure=null;
    try{Promise.resolve(open(uri)).catch(err=>{failure=err})}
    catch(err){failure=err}
  };
  send();
  for(let n=0;n<10;n++){
    await sleep(220);
    if(failure)break;
    const live=findSettings(await read());
    if(live)return live;
  }
  // Recheck after the last poll in case the frame arrived late.
  if(!failure){
    const late=findSettings(await read());
    if(late)return late;
  }
  const ready=await activate({aumid:settings,hosted:true});
  if(!ready&&failure)throw failure;
  if(ready&&uri!=='ms-settings:'){
    // Package activation opens the home page. Restore the requested subpage.
    await open(uri);
    await sleep(220);
  }
  for(let n=0;n<8;n++){
    const live=findSettings(await read());
    if(live)return live;
    await sleep(220);
  }
  throw Error('Settings window timeout');
}
module.exports={findSettings,launchSettings,settings};
