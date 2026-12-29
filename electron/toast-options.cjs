const {sourceKey}=require('./notice-rules.cjs');
const names={
  'windows.defender.securitycenter':'Безопасность Windows',
  'microsoft.skydrive.desktop':'OneDrive',
  'microsoft.office.outlook.exe.15':'Outlook',
  'windows.systemtoast.lowdisk':'Мало места на диске',
  'windows.systemtoast.startupapp':'Автозагрузка',
  'windows.systemtoast.autoplay':'Автозапуск носителей',
  'windows.systemtoast.explorer':'Проводник',
  'windows.systemtoast.bthprops':'Bluetooth',
  'windows.systemtoast.graphics.autohdr':'Автоматический HDR'
};
function fallback(id,key){
  if(names[key])return names[key];
  if(/^NotifyIconGeneratedAumid_/i.test(id))return 'Значок в трее';
  if(/^Chrome\._crx_/i.test(id))return 'Приложение Chrome';
  return id.split(/[\\/]/).pop().replace(/_[a-z\d]{13}!.+$/i,'').replace(/^Windows\.SystemToast\./i,'')
    .replace(/^[a-f\d]{8}\./i,'').replace(/\.exe$/i,'').slice(0,80)||'Windows';
}
module.exports=function make(control,senders,identify){
  let known=new Map(),busy=false;
  async function run(op,value){
    const raw=await control('ToastOptions.exe',op,value);
    if(raw?.status!=='ok'||!Array.isArray(raw.items))return {status:raw?.status||'error'};
    known=new Map();
    const apps=senders(),duplicates=new Map();
    const items=raw.items.map(({id,label,png,enabled,banner,time})=>{
      const key=id.toLowerCase(),source=sourceKey(key),app=apps.get(source);
      const name=app?.name||label||fallback(id,key);
      const {appKey,icon}=app||identify({appId:id,name});
      const trayIcon=typeof png==='string'&&/^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(png)?'data:image/png;base64,'+png:undefined;
      known.set(source,{id,banner,enabled});
      duplicates.set(name,(duplicates.get(name)||0)+1);
      return {source,name,appKey,icon:icon||trayIcon,enabled,banner,time};
    });
    for(const row of items)if(duplicates.get(row.name)>1)row.suffix=row.source.slice(0,5);
    return {status:'ok',seconds:raw.seconds,enabled:raw.enabled,managed:raw.managed,items};
  }
  return async request=>{
    if(busy)return {status:'busy'};
    busy=true;
    try{
      if(request?.op==='read')return await run('read');
      if(request?.op!=='set')return {status:'invalid'};
      const {field,source,before,after}=request;
      const item=source===null?null:known.get(source);
      if(source!==null&&!item)return {status:'stale'};
      if(field==='seconds'){
        if(item||!Number.isInteger(before)||before<=0||before>=86400||![5,7,15,30,60,300].includes(after))return {status:'invalid'};
      }else{
        if(field!=='enabled'&&!(item&&field==='banner')||![0,1].includes(before)||after!==1-before)return {status:'invalid'};
        if(item&&(item[field]!==before||field==='banner'&&item.enabled!==1))return {status:'stale'};
      }
      const token=item?Buffer.from(item.id).toString('base64'):'-';
      const result=await run('change',[field,token,before,after].join(':'));
      if(result.status==='ok'&&(item?known.get(source):result)?.[field]!==after)return {status:'save'};
      return result;
    }finally{busy=false}
  };
};
