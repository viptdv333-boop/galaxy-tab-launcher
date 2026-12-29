const path=require('node:path');
const {execFile}=require('node:child_process');
function native(args){
  return new Promise(resolve=>execFile(path.join(__dirname,'../native/VpnPanel.exe'),args,{
    windowsHide:true,timeout:args[0]==='connect'?0:5500,encoding:'utf8'
  },(error,out)=>{
    try{if(!error)return resolve(JSON.parse(out))}catch{}
    resolve({status:'unavailable'});
  }));
}
module.exports=function vpn({catalog,lookup,open,run=native,tun,signal=()=>{}}){
  let revision=0;
  async function requestTun(action,id){
    const n=++revision;
    const result=await tun(action,id);
    if(n===revision&&!result?.busy)signal(result?.on===true);
    return result;
  }
  const seen=new WeakMap();
  let busy=false,switching=false;
  const target=d=>path.win32.basename(lookup(d.id)?.target||'');
  function clients(items){
    return items.filter(d=>/^(AmneziaVPN|WireGuard|OpenVPNConnect|Hiddify|nekoray|Outline|ProtonVPN)\.exe$/i.test(target(d)))
      .map(({id,name})=>({id,name}));
  }
  return async function handle(owner,action,id){
    // Both the shade and the separate Settings process share this one TUN controller.
    if(action==='tun-status')return owner.confirmingTun||switching?{status:'busy',busy:true}:requestTun(action);
    if(action==='tun-set'){
      if(typeof id!=='boolean')return null;
      if(owner.confirmingTun||busy)return {status:'busy',busy:true};
      owner.confirmingTun=true;busy=true;switching=true;
      try{return await requestTun(action,id)}
      finally{owner.confirmingTun=false;busy=false;switching=false}
    }
    if(action==='status')return run(['status']);
    if(action==='client'){
      if(!seen.get(owner)?.clients?.some(d=>d.id===id)||!clients(catalog()).some(d=>d.id===id))return false;
      return open(id);
    }
    if(action==='read'){
      const data=await run(['read']);
      const apps=catalog();
      const result={...data,clients:clients(apps),hasV2ray:apps.some(d=>/^v2rayN\.exe$/i.test(target(d))),busy};
      seen.set(owner,result);
      return result;
    }
    if(!['connect','disconnect'].includes(action)||busy||typeof id!=='string'||!/^[0-9A-F]{64}$/.test(id))return null;
    const row=seen.get(owner)?.rows?.find(d=>d.token===id);
    if(!row||row.connected!==(action==='disconnect'))return null;
    seen.delete(owner);busy=true;
    try{return await run([action,id])}finally{busy=false}
  };
};
