const path=require('node:path');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const {tasks}=require('../src/edgeTasks.mjs');
const office={
  mail:['OUTLOOK.EXE','/c','ipm.note'],
  event:['OUTLOOK.EXE','/c','ipm.appointment'],
  contact:['OUTLOOK.EXE','/c','ipm.contact'],
  todo:['OUTLOOK.EXE','/c','ipm.task'],
  word:['WINWORD.EXE','/w'],
  slides:['POWERPNT.EXE','/B']
};
function run(file,args){
  return new Promise(resolve=>{
    const child=spawn(file,args,{cwd:path.dirname(file),windowsHide:false,detached:true,stdio:'ignore',shell:false});
    child.once('error',()=>resolve(false));
    child.once('spawn',()=>{child.unref();resolve(true)});
  });
}
module.exports=function({capture,search,cast,settings,launch=run,exists=fs.existsSync,env=process.env}){
  const roots=[...new Set([env.ProgramFiles,env['ProgramFiles(x86)']].filter(d=>d&&path.isAbsolute(d)))];
  const commands=new Map();
  const notes=env.SystemRoot&&path.join(env.SystemRoot,'System32','notepad.exe');
  if(notes&&exists(notes))commands.set('note',[notes]);
  for(const [id,[exe,...args]] of Object.entries(office)){
    const file=roots.map(base=>path.join(base,'Microsoft Office','Root','Office16',exe)).find(exists);
    if(file)commands.set(id,[file,...args]);
  }
  const pages=new Set(['soundMixer','battery','bluetooth','wifi','vpn','shortcuts']);
  const available=Object.keys(tasks).filter(id=>commands.has(id)||pages.has(id)||['capture','search','cast'].includes(id));
  async function open(id,display){
    if(!available.includes(id))return false;
    if(commands.has(id)){
      const [file,...args]=commands.get(id);
      return launch(file,args);
    }
    if(pages.has(id))return settings(id);
    if(id==='capture')return capture(display);
    if(id==='search')return search();
    if(id==='cast')return cast();
    return false;
  }
  // Bind commands to a catalog identity, never a translated name or a renderer path.
  const officeActions=new Map();
  for(const id of Object.keys(office)){
    const file=commands.get(id)?.[0].toLowerCase();
    if(!file)continue;
    if(!officeActions.has(file))officeActions.set(file,[]);
    officeActions.get(file).push(id);
  }
  function actionsFor(app){
    if(!app)return [];
    if(app.id==='settings')return ['wifi','bluetooth','vpn','battery'];
    if(app.aumid==='Microsoft.ScreenSketch_8wekyb3d8bbwe!App')return ['capture'];
    if(!app.target||app.arguments)return [];
    return officeActions.get(path.normalize(app.target).toLowerCase())||[];
  }
  return {available,open,actionsFor};
};
