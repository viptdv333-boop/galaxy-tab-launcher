// One worker per Settings window. Native endpoint and session IDs never cross IPC.
const token=/^[a-f0-9]{32}$/;
module.exports=function audioSettings(backend=require('./media.cjs').worker()){
  let offered,tail=Promise.resolve(),closed=false,outstanding=0;
  function command(action,id,value){
    if(action==='read')return 'audio read';
    if(!offered||typeof id!=='string'||!token.test(id))return;
    if(action==='output'||action==='input'){
      if(offered.canSwitch&&offered[action+'s']?.some(d=>d.token===id&&!d.selected))return 'audio '+action+' '+id;
      return;
    }
    const match=typeof action==='string'&&/^(mic|speaker|app)-(mute|level)$/.exec(action);
    if(!match||!Number.isInteger(value)||value<0||value>(match[2]==='mute'?1:100))return;
    const list={mic:'inputs',speaker:'outputs',app:'apps'}[match[1]];
    const row=offered[list]?.find(d=>d.token===id);
    if(!row||(list!=='apps'&&!row.selected)||row[match[2]==='level'?'volume':'mute']==null)return;
    return 'audio '+action+' '+id+' '+value;
  }
  function request(action,id,value){
    if(closed||outstanding>=12)return Promise.resolve(null);
    outstanding++;
    tail=tail.then(async()=>{
      if(closed)return null;
      const line=command(action,id,value);
      if(!line)return null;
      offered=await backend.run(line);
      return offered;
    }).catch(()=>{offered=null;return null}).finally(()=>{outstanding--});
    return tail;
  }
  return {request,stop(){closed=true;offered=null;backend.stop()}};
};
