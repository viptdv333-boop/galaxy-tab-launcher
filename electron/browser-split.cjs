// Only plain browser entries at their installation paths can request another
// window. Never replay a saved URL, a web app id or a profile shortcut.
const path=require('node:path').win32;
const {spawn}=require('node:child_process');
module.exports=function browserSplit(find,env=process.env,start=spawn){
  const commands=new Map();
  for(const root of [env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA]){
    if(!root||!path.isAbsolute(root))continue;
    for(const [relative,flag] of [
      ['Google/Chrome/Application/chrome.exe','--new-window'],
      ['Microsoft/Edge/Application/msedge.exe','--new-window'],
      ['Mozilla Firefox/firefox.exe','-new-window']
    ])commands.set(path.join(root,relative).toLowerCase(),flag);
  }
  const plain=app=>!app.arguments||/^--source-shortcut-location=(?:start-menu|desktop)$/i.test(app.arguments);
  const flag=app=>app?.target&&app.source&&plain(app)&&!app.portable&&!app.aumid&&commands.get(app.target.toLowerCase());
  const supports=app=>!!flag(app);
  async function open(id){
    const app=find(id),arg=flag(app);
    if(!arg)return false;
    return new Promise(resolve=>{
      const child=start(app.target,[arg,'about:blank'],{shell:false,cwd:path.dirname(app.target),stdio:'ignore',detached:true});
      child.once('error',()=>resolve(false));
      child.once('spawn',()=>{child.unref();resolve(true)});
    }).catch(()=>false);
  }
  // Both the Desktop and Start menu may contain a shortcut to this installation.
  // Preserve saved shortcut IDs, but bind launches and window matching to one ID.
  let aliases=new Map();
  function catalog(entries){
    aliases=new Map();
    const byFile=new Map();
    for(const app of entries){
      if(!supports(app))continue;
      const file=app.target.toLowerCase();
      if(!byFile.has(file))byFile.set(file,app.id);
      aliases.set(app.id,byFile.get(file));
    }
  }
  const canonical=id=>aliases.get(id)||id;
  return {supports,open,known:id=>supports(find(id)),catalog,canonical};
};
