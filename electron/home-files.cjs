// The desktop holds a display label and an opaque, Windows-protected target.
// Only the system picker and trusted native file drops supply new paths.
const path=require('node:path').win32;
const fs=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {formats,homeType}=require('./file-types.cjs');
const allowed=p=>typeof p==='string'&&p.length<=32767&&/^[a-z]:\\/i.test(p)&&p===path.normalize(p)&&
  !/[\x00-\x1f:"<>|?*\u202a-\u202e\u2066-\u2069]/.test(p.slice(2))&&!/[. ](\\|$)/.test(p);
function fileId(file,type){
  return 'file:'+createHash('sha256').update(JSON.stringify([file,type])).digest('hex');
}
async function inspect(file,generic=false){
  if(!allowed(file))return null;
  const st=await fs.lstat(file);
  const type=st.isDirectory()?'folder':st.isFile()&&(homeType(file)||(generic&&'file'));
  if(!type||st.isSymbolicLink())return null;
  const name=path.basename(file)||file;
  const id=fileId(file,type);
  return {name,id,type};
}
// Without Explorer as the desktop shell, openPath can acknowledge a
// folder without creating a window. Launch the file manager explicitly.
function openFolder(file){
  return new Promise(resolve=>{
    const child=require('node:child_process').spawn(path.join(process.env.SystemRoot,'explorer.exe'),[file],
      {detached:true,stdio:'ignore'});
    child.once('error',()=>resolve(false));
    child.once('spawn',()=>{child.unref();resolve(true)});
  });
}
module.exports=function homeFiles({safeStorage,dialog,shell,openFile=require('./file-open.cjs'),openDirectory=openFolder,transfer=require('./file-transfer.cjs')}){
  let picking=false,transferring=false;
  async function decode(arg){
    if(typeof arg?.token!=='string'||arg.token.length>300000)return null;
    const {result}=await safeStorage.decryptStringAsync(Buffer.from(arg.token,'base64'));
    const {kind,file}=JSON.parse(result);
    if(kind!=='home-file-v1'||!allowed(file)||fileId(file,arg.type)!==arg.id||(path.basename(file)||file)!==arg.name)return null;
    return file;
  }
  async function target(arg){
    const file=await decode(arg);
    if(!file||arg.unavailable)return null;
    const item=await inspect(file,arg.type==='file');
    if(!item||item.name!==arg.name||item.id!==arg.id||item.type!==arg.type)return null;
    return {file,...item};
  }
  async function add(paths,generic=false){
    if(!Array.isArray(paths)||!paths.length||paths.length>48)return {error:'limit'};
    const result=[];
    for(const file of new Set(paths)){
      const tile=await inspect(file,generic).catch(()=>null);
      if(!tile)continue;
      const secret=await safeStorage.encryptStringAsync(JSON.stringify({kind:'home-file-v1',file}));
      result.push({...tile,token:secret.toString('base64')});
    }
    return {items:result,skipped:new Set(paths).size-result.length};
  }
  async function request(win,action,arg){
    try{
      if(action==='drop'||action==='pin')return await add(arg,action==='pin');
      if(action==='pick'&&(arg==='folder'||arg==='file')){
        if(picking)return null;
        picking=true;
        try{
          const folder=arg==='folder';
          const response=await dialog.showOpenDialog(win,{
            title:folder?'Ярлык папки':'Ярлыки файлов',buttonLabel:'На главный экран',
            properties:[folder?'openDirectory':'openFile','multiSelections','dontAddToRecent'],
            ...(!folder?{filters:[{name:'Все файлы',extensions:['*']},{name:'Документы и медиафайлы',extensions:[...formats.keys()]}]}:{})
          });
          if(response.canceled||win.isDestroyed())return null;
          return await add(response.filePaths,true);
        }finally{picking=false}
      }
      if(action==='copy'||action==='share'){
        if(transferring||!Array.isArray(arg)||!arg.length||arg.length>48)return null;
        transferring=true;
        try{
          const paths=new Set();
          for(const token of arg){
            const item=await target(token);
            if(!item||paths.has(item.file)||action==='share'&&item.type==='folder')return null;
            paths.add(item.file);
          }
          if(win.isDestroyed()||!win.isFocused()||win.isMinimized())return null;
          return {ok:await transfer(action,[...paths])};
        }finally{transferring=false}
      }
      if(action==='trash'){
        if(transferring||!shell||!win.isFocused()||win.isMinimized())return null;
        transferring=true;
        try{
          const item=await target(arg);
          if(!item||item.type==='folder'||win.isDestroyed())return null;
          const stamp=async()=>{
            const st=await fs.lstat(item.file,{bigint:true});
            if(!st.isFile()||st.isSymbolicLink())throw Error('changed');
            return [st.dev,st.ino,st.size,st.mtimeNs,st.birthtimeNs].join(':');
          };
          const before=await stamp();
          const answer=await dialog.showMessageBox(win,{type:'question',title:'Удалить файл',
            message:'Переместить «'+item.name+'» в корзину?',
            detail:item.file+'\n\nБудет удалён исходный файл. Если папка синхронизируется, изменение передастся на другие устройства.',
            buttons:['Отмена','В корзину'],defaultId:0,cancelId:0,noLink:true});
          if(answer.response!==1)return {error:'cancelled'};
          if(win.isDestroyed()||win.isMinimized()||!win.isVisible()||before!==await stamp())return {error:'changed'};
          await shell.trashItem(item.file);
          return {ok:true};
        }finally{transferring=false}
      }
      if(!['open','runas','open-with'].includes(action))return null;
      const item=await target(arg);
      if(!item||win.isDestroyed())return null;
      if(action!=='open'&&(!win.isFocused()||win.isMinimized()||item.type==='folder'))return null;
      if(action==='runas'&&!require('../src/fileActions.mjs').canRunAs(item.file))return null;
      return {ok:item.type==='folder'?await openDirectory(item.file):await openFile(item.file,action)};
    }catch(error){return {error:error.fileError||'unavailable'}}
  }
  // This is a parent-only method. No renderer can supply a destination.
  request.relocate=async(changes,links)=>{
    if(!Array.isArray(links)||!Array.isArray(changes)||changes.some(c=>!allowed(c.from)||!allowed(c.to)))throw Error('invalid');
    const patches=[];
    const targets=new Map(changes.map(c=>[c.from.toLowerCase(),c]));
    for(const tile of links){
      // The old path may already be gone. Authenticate it without opening it.
      const old=await decode(tile).catch(()=>null);
      if(!old)continue;
      let cursor=old,match;
      while(cursor!==path.dirname(cursor)){
        match=targets.get(cursor.toLowerCase());
        if(match)break;
        cursor=path.dirname(cursor);
      }
      if(!match)continue;
      const file=cursor===old?match.to:path.join(match.to,path.relative(cursor,old));
      if(!allowed(file))throw Error('invalid');
      const type=tile.type==='folder'?'folder':homeType(file)||'file';
      const item=await inspect(file,tile.type==='file'&&!tile.unavailable).catch(()=>null);
      const secret=await safeStorage.encryptStringAsync(JSON.stringify({kind:'home-file-v1',file}));
      const next={name:path.basename(file),type,id:fileId(file,type),token:secret.toString('base64')};
      if(!item||item.type!==type)next.unavailable=true;
      patches.push({id:tile.id,before:tile.token,next});
    }
    return patches;
  };
  return request;
};
