// Resolve all launcher surfaces against the same live Windows identity.
function systemKey(w){
  const file=w.file||'',host=/\\applicationframehost\.exe$/i.test(file);
  if(/\\systemsettings\.exe$/i.test(file)||/^windows\.immersivecontrolpanel_/i.test(w.appId||'')||
     (host&&/^(настройки|параметры|settings)$/i.test(w.title)))return 'settings';
  if(/\\calculatorapp\.exe$/i.test(file)||/^microsoft\.windowscalculator_/i.test(w.appId||'')||
     (host&&/^(калькулятор|calculator)$/i.test(w.title)))return 'calc';
  return /\\explorer\.exe$/i.test(file)?'files':null;
}
function createActivator({list,key,focus,launch}){
  const pending=new Map();
  async function activate(id){
    const match=async()=>(await list()).find(w=>key(w)===id);
    const live=await match();
    if(!live)return launch(id);
    if(await focus(live.id))return true;
    // A window might have closed between enumeration and activation.
    const retry=await match();
    return retry?focus(retry.id):launch(id);
  }
  return id=>{
    if(!pending.has(id))pending.set(id,activate(id).finally(()=>pending.delete(id)));
    return pending.get(id);
  };
}
module.exports={systemKey,createActivator};
