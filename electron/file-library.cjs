const fs=require('node:fs/promises'),path=require('node:path').win32;
const {homeType,fileType}=require('./file-types.cjs');
const groups={recent:'Недавние файлы',photo:'Изображения',video:'Видео',music:'Аудио',document:'Документы',archive:'Архивы',installer:'Установочные файлы'};
const personal=new Set(['downloads','documents','desktop','pictures','videos','music']);
const ignore=/^(?:\.|\$|node_modules$|__pycache__$|desktop\.ini$|thumbs\.db$|~\$)/i;
function category(file){
  if(/\.(?:exe|msi|msix|msixbundle|appx|appxbundle)$/i.test(file))return 'installer';
  return homeType(file)?fileType(file):null;
}
// Each window owns its cursor. Only explicit library visits start a scan.
// No content reads, shortcut launches, local databases or background watchers.
module.exports=function library({folders,history,resolve,now=Date.now}){
  const opened=new Map();
  function remember(file){
    const key=file.toLowerCase();
    opened.delete(key);opened.set(key,{file,used:now()});
    if(opened.size>150)opened.delete(opened.keys().next().value);
  }
  async function* candidates(key,check,stop){
    const sources=folders().filter(r=>personal.has(r.meta?.place)&&r.file.length>3);
    if(key==='recent'){
      yield* opened.values();
      // Windows maintains these links. Resolve targets as data, never follow
      // shortcut arguments or UNC links. Sort using link time, not target atime.
      if(history&&resolve){
        const links=await fs.readdir(history,{withFileTypes:true}).catch(()=>[]);
        let slice=Date.now();
        for(const d of links){
          if(stop())return;
          if(!d.isFile()||!d.name.toLowerCase().endsWith('.lnk'))continue;
          if(Date.now()-slice>15){yield null;slice=Date.now()}
          try{
            const link=path.join(history,d.name),st=await fs.lstat(link);
            if(!st.isFile()||st.isSymbolicLink())continue;
            const file=resolve(link)?.target;
            if(typeof file==='string'&&/^[A-Z]:\\/i.test(file)&&category(file)&&!ignore.test(path.basename(file)))
              yield {file,used:st.mtimeMs};
          }catch{}
        }
      }
    }
    const queue=sources.filter(r=>key!=='recent'||r.meta.place==='downloads').map(r=>r.file);
    const visited=new Set();
    for(let n=0;n<queue.length&&!stop();n++){
      const dir=queue[n],id=dir.toLowerCase();
      if(visited.has(id))continue;
      visited.add(id);
      yield null;
      try{
        if(!(await check(dir)).isDirectory())continue;
        const children=await fs.readdir(dir,{withFileTypes:true});
        for(const d of children){
          if(ignore.test(d.name)||d.isSymbolicLink())continue;
          const file=path.join(dir,d.name);
          if(d.isDirectory()&&key!=='recent')queue.push(file);
          else if(d.isFile()&&(key==='recent'?category(file):category(file)===key))yield {file};
        }
      }catch{ /* deleted or inaccessible location */ }
    }
  }
  async function* scan(key,check,stop){
    if(!Object.hasOwn(groups,key))throw Error('missing');
    const seen=new Set(),recent=key==='recent';
    let batch=[],page=[],start=Date.now();
    async function flush(){
      const stats=await Promise.all(batch.map(c=>check(c.file).catch(()=>null)));
      for(const [i,st] of stats.entries()){
        if(!st?.isFile())continue;
        const {file,used,download}=batch[i],id=file.toLowerCase();
        const time=download?Math.max(used||0,st.birthtimeMs,st.mtimeMs):used??st.mtimeMs;
        if(recent&&!used&&time<now()-30*86400000)continue;
        if(seen.has(id))continue;
        seen.add(id);page.push({file,st,time});
      }
      batch=[];
    }
    // Sort all recent sources together, keeping the latest occurrence of
    // each path, including a download made after an earlier visit.
    const visits=recent?new Map():null;
    for await(const c of candidates(key,check,stop)){
      if(stop())return;
      if(c){
        const id=c.file.toLowerCase();
        if(recent){
          const previous=visits.get(id);
          if(!previous)visits.set(id,{...c,download:!c.used});
          else if(!c.used)previous.download=true;
          else previous.used=Math.max(previous.used||0,c.used);
        }else if(!seen.has(id))batch.push(c);
      }
      if(batch.length>=12)await flush();
      if(!recent&&(page.length>=120||Date.now()-start>=125)){
        await flush();yield page;page=[];start=Date.now();
      }
    }
    if(recent){
      for(const c of visits.values()){
        if(stop())return;
        batch.push(c);if(batch.length>=12)await flush();
      }
    }
    await flush();
    if(recent){page.sort((a,b)=>b.time-a.time);page.length=Math.min(page.length,150)}
    return page;
  }
  return {groups,remember,scan};
};
