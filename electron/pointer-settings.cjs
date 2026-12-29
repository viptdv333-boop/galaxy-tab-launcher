const {execFile}=require('node:child_process');
const path=require('node:path');
const bits=new Set(['precision','swap','keep','tap','drag','twoTap','rightZone','pan','zoom','reverse']);
const valid=(key,n)=>Number.isInteger(n)&&(bits.has(key)?n===0||n===1:key==='speed'||key==='padSpeed'?n>=1&&n<=20:
  key==='lines'?n>=-1&&n<=100:key==='sensitivity'?n>=0&&n<=4:key==='delay'?n>=0&&n<=3:key==='rate'?n>=0&&n<=31:false);
const run=args=>new Promise(done=>{
  execFile(path.join(__dirname,'../native/PointerSettings.exe'),args,{timeout:4400,windowsHide:true},(error,out)=>{
    try{done(error?null:JSON.parse(out))}catch{done(null)}
  });
});
module.exports=(focused,execute=run)=>{
  let current=Promise.resolve(),reading=null;
  return (key,value)=>{
    const read=key==='read';
    if(!read&&(!valid(key,value)||!focused()))return Promise.resolve(null);
    if(read&&reading)return reading;
    const job=current.then(()=>read?execute(['read']):focused()?execute([key,String(value)]):null).catch(()=>null);
    current=job;
    reading=read?job:null;
    job.then(()=>{if(reading===job)reading=null});
    return job;
  };
};
