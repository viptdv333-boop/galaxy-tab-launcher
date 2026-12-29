const {execFile}=require('node:child_process');
const path=require('node:path');
const calculator='Microsoft.WindowsCalculator_8wekyb3d8bbwe!App';
function activate(key){
  return new Promise((resolve,reject)=>execFile(path.join(__dirname,'../native/AppStart.exe'),[key],
    {windowsHide:true,timeout:16500,encoding:'utf8'},(err,out,detail)=>{
      const pid=Number(out.trim());
      if(err||!Number.isInteger(pid)||pid<1)reject(Error(detail.match(/0x[\da-f]{8}/i)?.[0]||'activation failed'));
      else resolve(pid);
    }));
}
function frame(w){return /\\applicationframehost\.exe$/i.test(w.file||'')}
function loaded(w){return !frame(w)||w.client!==0}
function create({ensure,release,read,report,start=activate,sleep=ms=>new Promise(done=>setTimeout(done,ms))}){
  const pending=new Map(),watch=new Set();
  let opening=0;
  const lower=s=>String(s||'').toLowerCase();
  function needsHost(rows){
    return opening>0||rows.some(w=>watch.has(lower(w.appId))&&loaded(w));
  }
  async function launch(key,hosted){
    const name=lower(key);
    if(hosted)opening++;
    try{
      if(hosted)await ensure();
      const pid=await start(key);
      for(let i=0;i<48;i++){
        if(i)await sleep(i<8?120:265);
        const rows=await read().catch(()=>null);
        const live=rows?.find(w=>loaded(w)&&(lower(w.appId)===name||
          (frame(w)?w.client===pid:!w.appId&&w.id?.split('-')[1]===String(pid))));
        if(!live)continue;
        if(hosted)watch.add(lower(live.appId)||name);
        report('Package opened '+(hosted?'hosted':'direct'));
        return true;
      }
      report('Package window timeout');
      return false;
    }catch(err){report('Package '+err.message);return false;}
    finally{if(hosted){opening--;release();}}
  }
  function open(entry){
    const key=entry.id==='calc'?calculator:entry.aumid;
    if(!/^[\w.-]+![\w.-]+$/.test(key||''))return Promise.resolve(false);
    const name=lower(key);
    if(!pending.has(name)){
      const hosted=entry.id==='calc'||entry.hosted!==false;
      pending.set(name,launch(key,hosted).finally(()=>pending.delete(name)));
    }
    return pending.get(name);
  }
  // Rebuild only the set of applications which rely on the existing
  // Windows frame host. A regular desktop application must not pin it.
  function inherit(rows){
    for(const w of rows){
      const key=lower(w.appId);
      if(key&&loaded(w)&&(frame(w)||key===lower(calculator)))watch.add(key);
    }
  }
  return {open,needsHost,inherit};
}
module.exports={create,loaded,calculator};
