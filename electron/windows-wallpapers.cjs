const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFile}=require('node:child_process');
const {nativeImage}=require('electron');
const root=process.env.SystemRoot;
const types={'.jpeg':'jpeg','.jpg':'jpeg','.webp':'webp','.png':'png','.bmp':'bmp','.avif':'avif'};
const groups={Windows:'Windows',ThemeA:'Свечение',ThemeB:'Захваченное движение',ThemeC:'Восход',ThemeD:'Течение',Spotlight:'Windows: интересное'};
const digest=value=>createHash('sha256').update(value).digest('hex');
const normalize=file=>path.resolve(file).toLowerCase();
const valid=s=>s?.isFile()&&s.size>0&&s.size<=64*1024*1024;
const dir=async folder=>(await fs.readdir(folder,{withFileTypes:true}).catch(()=>[])).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
function current(){
  return new Promise(resolve=>execFile(path.join(root,'System32','reg.exe'),
    ['query','HKCU\\Control Panel\\Desktop','/v','WallPaper'],{windowsHide:true,timeout:2500},
    (err,stdout)=>resolve(err?'':stdout.match(/WallPaper\s+REG_(?:EXPAND_)?SZ\s+([^\r\n]+)/i)?.[1].trim()||'')));
}
async function scan(){
  const currentFile=current(),files=new Map();
  async function collect(base,group,depth){
    for(const item of await dir(base)){
      const file=path.join(base,item.name);
      if(item.isDirectory()&&depth<2){await collect(file,group||item.name,depth+1);continue;}
      const ext=path.extname(item.name).toLowerCase();
      if(!item.isFile()||!types[ext])continue;
      const stat=await fs.lstat(file).catch(()=>null);
      if(!valid(stat))continue;
      const stem=path.parse(item.name).name.replace(/_\d+x\d+$/i,'').toLowerCase();
      const key=(group||'Windows')+'/'+stem;
      const prev=files.get(key);
      const entry={file,group:group||'Windows',stat,type:types[ext],paths:[...(prev?.paths||[]),normalize(file)]};
      if(!prev||stat.size>prev.stat.size)files.set(key,entry);
      else prev.paths=entry.paths;
    }
  }
  await collect(path.join(root,'Web','Wallpaper'),'',0);
  await collect(path.join(root,'Web','4K','Wallpaper'),'',0);
  const active=await currentFile;
  // Windows stores a rendered copy even for a photo in a private or removable folder.
  // Never read a path supplied by the renderer or follow a registry value to a share.
  const list=[...files.values()];
  const order=Object.keys(groups);
  list.sort((a,b)=>(order.indexOf(a.group)+1||99)-(order.indexOf(b.group)+1||99));
  if(active){
    const match=list.find(x=>x.paths.includes(normalize(active)));
    if(match)match.active=true;
    else if(process.env.APPDATA){
      const file=path.join(process.env.APPDATA,'Microsoft','Windows','Themes','TranscodedWallpaper');
      const stat=await fs.lstat(file).catch(()=>null);
      if(valid(stat))list.unshift({file,stat,type:'jpeg',group:'Текущий фон',active:true});
    }
  }
  const unique=[],hashes=new Map(),sizes=new Set(),repeats=new Set();
  for(const {stat:{size}} of list){if(sizes.has(size))repeats.add(size);sizes.add(size)}
  for(const row of list){
    if(repeats.has(row.stat.size)){
      const hash=await fs.readFile(row.file).then(digest).catch(()=>null);
      if(!hash)continue;
      if(hashes.has(hash)){if(row.active)hashes.get(hash).active=true;continue}
      hashes.set(hash,row);
    }
    row.id=digest(normalize(row.file)+'|'+row.stat.mtimeMs+'|'+row.stat.size);
    unique.push(row);
  }
  return unique;
}
module.exports=function wallpaperService(){
  let catalog,last=0,pending;
  const thumbs=new Map();
  return async(action,id)=>{
    if(!root)return null;
    if(action==='list'||action==='refresh'){
      if(action==='refresh'||!catalog||Date.now()-last>8000){
        pending??=scan().then(rows=>{
          catalog=new Map(rows.map(r=>[r.id,r]));
          for(const k of thumbs.keys())if(!catalog.has(k))thumbs.delete(k);
          last=Date.now();
        }).finally(()=>{pending=null});
        await pending;
      }
      return [...catalog.values()].map(r=>({id:r.id,group:groups[r.group]||r.group,active:!!r.active}));
    }
    const row=catalog?.get(id);
    if(!row||!['read','thumb'].includes(action))return null;
    const stat=await fs.lstat(row.file).catch(()=>null);
    if(!valid(stat)||stat.mtimeMs!==row.stat.mtimeMs||stat.size!==row.stat.size)return null;
    if(action==='read')return {bytes:await fs.readFile(row.file),type:'image/'+row.type};
    if(!thumbs.has(id)){
      const img=await nativeImage.createThumbnailFromPath(row.file,{width:384,height:256});
      if(img.isEmpty())return null;
      if(thumbs.size>=120)thumbs.delete(thumbs.keys().next().value);
      thumbs.set(id,'data:image/jpeg;base64,'+img.toJPEG(86).toString('base64'));
    }
    return thumbs.get(id);
  };
};
