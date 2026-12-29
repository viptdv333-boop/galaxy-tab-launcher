const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const apps=require('./appCatalog.cjs').listApps().filter(a=>a.target&&!['files','calc'].includes(a.id));
const sources=JSON.parse(fs.readFileSync(path.join(__dirname,'start-menu-catalog.json'),'utf8').replace(/^\uFEFF/,''));
const paths=apps.map(a=>{
  const link=sources.find(x=>x.target===a.target&&x.name===a.name)?.source;
  return /chrome_proxy\.exe$/i.test(a.target)&&link&&fs.existsSync(link)?link:a.target;
});
const lines=execFileSync(path.join(__dirname,'../native/Icons.exe'),[],{
  input:JSON.stringify(paths),windowsHide:true,timeout:60000,maxBuffer:32000000
}).toString().split(/\r?\n/);
const pack={};
apps.forEach((app,i)=>{if(lines[i])pack[app.id]='data:image/png;base64,'+lines[i];});
fs.writeFileSync(path.join(__dirname,'icon-pack.json'),JSON.stringify(pack));
console.log(Object.keys(pack).length,'icons');