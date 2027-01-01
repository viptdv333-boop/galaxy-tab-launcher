const fs=require('node:fs/promises'),path=require('node:path').win32;
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const transfer=require('./file-transfer.cjs');
const {searchTree}=require('./file-search.cjs');
const valid=n=>typeof n==='string'&&n.length>0&&n.length<=255&&!/[<>:"/\\|?*\0-\x1f\u202a-\u202e\u2066-\u2069]|[. ]$/.test(n)&&
  !/^(con|prn|nul|aux|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(n);
const normalized=p=>typeof p==='string'&&/^[A-Z]:\\/i.test(p)&&p===path.normalize(p)&&!p.slice(3).split('\\').filter(Boolean).some(n=>!valid(n));
const visible=d=>valid(d.name)&&!d.isSymbolicLink()&&!/^(?:\$recycle\.bin|system volume information|desktop\.ini|thumbs\.db)$/i.test(d.name);
const {fileType:kind}=require('./file-types.cjs');
function operate(action,source,target,track){
  return new Promise(resolve=>{
    const child=spawn(path.join(__dirname,'../native/TabletMove.exe'),[track?'copy-progress':action],{windowsHide:true,stdio:['pipe',track?'pipe':'ignore','ignore']});
    child.once('error',()=>resolve(false));child.stdin.on('error',()=>{});
    child.once('close',code=>resolve(code===0?true:track&&({3:'exists',4:'cancelled',5:'space'})[code]||false));
    const args=source+'\n'+target+'\n';
    if(!track){child.stdin.end(args,'utf8');return}
    require('node:readline').createInterface({input:child.stdout}).on('line',p=>{
      if(/^\d{1,2}$/.test(p))track.update(Number(p));
    });
    child.stdin.write(args+'start\n','utf8');
    track.watch(()=>child.stdin.end());
  });
}
async function check(p){
  if(!normalized(p))throw Error('unsafe');
  const stat=await fs.lstat(p);
  if(stat.isSymbolicLink()||!stat.isDirectory()&&!stat.isFile())throw Error('link');
  if((await fs.realpath(p)).toLowerCase()!==p.toLowerCase())throw Error('redirect');
  return stat;
}
const stamp=st=>[st.dev,st.ino,st.birthtimeMs,...(st.isFile()?[st.size,st.mtimeMs]:[])].join('/');
const code=e=>e.message==='bin'?'bin':['missing','changed','redirect','link'].includes(e.message)?'missing':({EPERM:'denied',EACCES:'denied',ENOENT:'missing',EEXIST:'exists',EBUSY:'busy',ENOSPC:'space'})[e.code]||'unavailable';
module.exports=function create({roots,library,recycle,thumbnail,focused,pin,stars,moved,open,openWith,trash,progress,explore,newWindow,drop,op=operate,share=transfer}){
  let destination,offer,cancelCopy,scan,binView,confirmation,searchIds=[];
  function stop(){stopped=true;cancelCopy?.()}
  let places=new Map(),entries=new Map(),inFavorites=false,carry=null,busy=false,ticket=0,stopped=false;
  // Parent columns are read-only. Only an item in the active listing may
  // be renamed, transferred or sent to the Recycle Bin.
  let parents=new Set(),side=new Map(),reading=new Map();
  const register=(index,file,name,type,stat,extra={})=>{
    const id=randomUUID();
    index.set(id,{file,type,stamp:stat?stamp(stat):null});
    return {id,name,type,...extra};
  };
  async function current(row){
    if(!row)throw Error('missing');
    const st=await check(row.file);
    if(row.stamp&&row.stamp!==stamp(st)||st.isDirectory()!==(row.type==='folder'))throw Error('changed');
    return st;
  }
  function column(id){
    if(!parents.has(id))return Promise.resolve({error:'missing'});
    if(reading.has(id))return reading.get(id);
    const revision=entries,dir=entries.get(id);
    const result=(async()=>{
      await current(dir);
      const files=await fs.readdir(dir.file,{withFileTypes:true});
      if(entries!==revision)return {error:'stale'};
      const items=[];
      for(const d of files){
        if(!visible(d)||!d.isFile()&&!d.isDirectory())continue;
        items.push(register(side,path.join(dir.file,d.name),d.name,d.isDirectory()?'folder':kind(d.name),null));
      }
      return {items};
    })().catch(e=>({error:code(e)}));
    reading.set(id,result);
    return result;
  }
  function group(index,key){
    const label=library.groups[key],id=randomUUID();
    index.set(id,{type:'collection',key});
    return {id,type:'collection',name:label,place:key,library:true};
  }
  async function more(cursor){
    const {value,done}=await cursor.stream.next();
    const items=(value||[]).map(({file,st,time})=>register(cursor.index,file,path.basename(file),kind(file),st,{
      time,size:st.size,parent:path.basename(path.dirname(file))||file.slice(0,2),starred:!!cursor.marked?.has(file.toLowerCase())
    }));
    return {items,more:!done};
  }
  function binPlace(index){
    const id=randomUUID();
    index.set(id,{type:'collection',bin:true});
    return {id,type:'collection',name:'Корзина',place:'recycle'};
  }
  async function list(p,collection=false,key,bin=false){
    const turn=++ticket;
    const index=new Map(),crumbs=[],items=[];
    const marked=await stars?.read().catch(()=>null);
    let cursor,next=false,skipped=0;
    if(bin){
      if(!recycle||carry)return {error:'busy'};
      const data=await recycle.list();
      skipped=data.skipped;
      crumbs.push(binPlace(index));
      for(const row of data.rows){
        const id=randomUUID();
        // No physical path, file handle, or ordinary file stamp in this view.
        index.set(id,{recycled:row.key});
        items.push({id,name:row.name,type:row.folder?'folder':kind(row.name),
          time:row.time,size:row.size,parent:row.parent,recycled:true});
      }
    }else if(key){
      const crumb=group(index,key);
      crumbs.push(crumb);
      cursor={id:crumb.id,marked,index,stream:library.scan(key,check,()=>stopped)};
      const page=await more(cursor);
      items.push(...page.items);next=page.more;
    }else if(collection){
      if(!marked)return {error:'favorites'};
      const crumb=register(index,null,'Избранное','collection');
      crumbs.push(crumb);
      for(const {file,type} of marked.values()){
        if(!normalized(file))continue;
        items.push(register(index,file,path.basename(file),type==='folder'?'folder':kind(file),null,{starred:true,parent:path.basename(path.dirname(file))||file.slice(0,2)}));
      }
    }else if(!p){
      for(const r of await roots())if(normalized(r.file))
        items.push(register(index,r.file,r.name,'folder',null,r.meta));
      if(recycle)items.unshift(binPlace(index));
      if(stars)items.push(register(index,null,'Избранное','collection',null,{place:'favorites'}));
      if(library)for(const key of Object.keys(library.groups))items.push(group(index,key));
    }else{
      if(!(await check(p)).isDirectory())return {error:'missing'};
      let part=path.parse(p).root;
      crumbs.push(register(index,part,part.slice(0,2),'folder'));
      for(const name of p.slice(3).split('\\').filter(Boolean)){
        part=path.join(part,name);crumbs.push(register(index,part,name,'folder'));
      }
      const files=await fs.readdir(p,{withFileTypes:true});
      let cursor=0;
      await Promise.all(Array.from({length:12},async()=>{
        while(cursor<files.length&&turn===ticket){
          const d=files[cursor++],name=d.name;
          if(!visible(d))continue;
          const file=path.join(p,name);
          const st=await fs.lstat(file).catch(()=>null);
          if(!st||st.isSymbolicLink()||!st.isDirectory()&&!st.isFile())continue;
          const type=st.isDirectory()?'folder':kind(name);
          items.push(register(index,file,name,type,st,{size:st.size,time:st.mtimeMs,starred:!!marked?.has(file.toLowerCase())}));
        }
      }));
    }
    if(turn!==ticket)return {error:'stale'};
    if(!p&&!collection)places=index;
    scan=next?cursor:null;
    binView=bin?crumbs[0].id:null;
    confirmation=null;
    entries=index;inFavorites=collection&&!key;
    searchIds=[];
    offer=null;destination=p?crumbs.at(-1).id:null;
    parents=new Set(crumbs.slice(-3,-1).map(c=>c.id));side=new Map();reading=new Map();
    return {items,crumbs,collection,...(bin?{bin,skipped}:{}),...(key?{library:key,more:next}:{}),carry:carry&&{action:carry.action,count:carry.rows.length}};
  }
  function childOf(dir,id){
    const child=entries.get(id);
    return child?.stamp&&child.type==='folder'&&path.dirname(child.file)===dir.file?child:null;
  }
  function selected(ids){
    if(!Array.isArray(ids)||ids.length===0||ids.length>1000||new Set(ids).size!==ids.length)return null;
    const rows=ids.map(id=>entries.get(id));
    return rows.every(r=>r?.stamp)?rows:null;
  }
  async function apply(msg){
    let {action,at,name,ids}=msg;
    let dir=at?(entries.get(at)||places.get(at)):null;
    if(action==='more'){
      if(!scan||!at||scan.id!==at)return {error:'stale'};
      const page=await more(scan);
      if(!page.more)scan=null;
      return page;
    }
    if(action==='recycle'&&recycle)return list(null,true,null,true);
    if(action==='list'){
      if(!at)return list(null);
      if(dir?.type==='collection')return list(null,true,dir.key,dir.bin);
      const folder=dir||side.get(at);
      if(folder?.type!=='folder')return {error:'missing'};
      await current(folder);return list(folder.file);
    }
    if(action==='path'){
      if(!normalized(name))return {error:'invalid'};
      return list(name);
    }
    if(action==='decline'){
      decline(msg.offer);
      return {ok:true};
    }
    if(!focused())return {error:'focus'};
    if(action==='find'){
      if(carry||!dir?.file||dir.type!=='folder'||typeof name!=='string'||name.length>120||
        /[\x00-\x1f]/.test(name)||!(await current(dir)).isDirectory())return {error:'invalid'};
      const result=await searchTree(dir.file,name,{check,visible});
      for(const id of searchIds)entries.delete(id);
      searchIds=[];
      const items=result.items.map(({file,st})=>{
        const item=register(entries,file,path.basename(file),st.isDirectory()?'folder':kind(file),st,{
          size:st.size,time:st.mtimeMs,parent:path.relative(dir.file,path.dirname(file))||'.'
        });
        searchIds.push(item.id);return item;
      });
      return {items,limited:result.limited};
    }
    if(action==='bin-confirm'){
      const pending=confirmation;confirmation=null;
      if(!pending||pending.view!==binView||pending.id!==msg.confirm||pending.until<Date.now())return {error:'missing'};
      return recycle.commit(pending.mode,pending.keys);
    }
    if(action==='bin-dismiss'){confirmation=null;return {ok:true}}
    if(action==='bin-plan'){
      confirmation=null;
      if(!binView||binView!==at||!Array.isArray(ids)||!ids.length||ids.length>50000||
        new Set(ids).size!==ids.length||!['restore','purge'].includes(msg.mode))return {error:'invalid'};
      const keys=ids.map(id=>entries.get(id)?.recycled);
      if(!keys.every(Boolean))return {error:'missing'};
      confirmation={id:randomUUID(),view:binView,mode:msg.mode,keys,until:Date.now()+120000};
      return {ok:true,confirm:confirmation.id};
    }
    if(action==='new-window'){
      if(!newWindow)return {error:'unavailable'};
      if(at&&(!dir||dir.type!=='folder'||!(await current(dir)).isDirectory()))return {error:'missing'};
      if(!focused())return {error:'focus'};
      return await newWindow(dir?.file)?{ok:true}:{error:'windows'};
    }
    if(action==='drop-folder'){
      // Bind both sides to this listing. No paths, breadcrumbs, parent
      // columns or links can become drop destinations.
      if(!destination||at!==destination||offer||carry)return {error:'missing'};
      const child=childOf(dir,msg.target),rows=selected(ids);
      if(!rows||!child||rows.includes(child))return {error:'missing'};
      await current(child);
      if(!focused())return {error:'focus'};
      offer={id:randomUUID(),rows,child};
      return {id:offer.id,at:destination,count:rows.length,name:path.basename(rows[0].file),folder:path.basename(child.file)};
    }
    if(action==='drop'){
      const from=selected(ids);
      if(!drop||!from||carry||!Number.isSafeInteger(msg.x)||!Number.isSafeInteger(msg.y))return {error:'missing'};
      return {ok:await drop(from,msg.x,msg.y)};
    }
    let received;
    if(action==='accept'){
      if(!offer||carry||offer.id!==msg.offer||at!==destination||!['copy','move'].includes(msg.mode))return {error:'missing'};
      received=offer;offer=null;
      if(received.child)dir=received.child;
      if(!(await current(dir)).isDirectory())return {error:'missing'};
      if(!focused())return {error:'focus'};
      carry={action:msg.mode,rows:received.rows};
      action='place';
    }
    if(action==='clear'){carry=null;return {ok:true}}
    if(action==='unstar'||action==='star'){
      const targets=Array.isArray(ids)&&ids.length&&ids.length<=1000&&ids.map(id=>entries.get(id));
      if(!stars||!targets||targets.some(r=>!r?.file||!r.stamp&&!inFavorites))return {error:'missing'};
      if(action==='star')for(const row of targets)await current(row);
      try{await stars.set(targets,action==='star');return {ok:true}}
      catch{return {error:'favorites'}}
    }
    let rows=selected(ids);
    if(action==='open'&&!rows&&Array.isArray(ids)&&ids.length===1&&side.has(ids[0]))rows=[side.get(ids[0])];
    if(!rows&&['pin','open','open-with','notepad','locate'].includes(action)&&Array.isArray(ids)&&ids.length===1&&inFavorites){
      const item=entries.get(ids[0]);
      if(item?.file)rows=[item];
    }
    if(action==='locate'&&rows?.length===1)return list(path.dirname(rows[0].file));
    if(action==='details'&&rows?.length===1){
      const row=rows[0],st=await current(row);
      return {ok:true,name:path.basename(row.file),location:path.dirname(row.file),type:row.type,
        size:st.isFile()?st.size:null,created:st.birthtimeMs,modified:st.mtimeMs};
    }
    if(action==='copy'||action==='move'){
      if(!rows)return {error:'missing'};
      carry={action,rows};return {ok:true};
    }
    if(['create','place','explore'].includes(action)){
      if(!dir?.file||(await current(dir)).isDirectory()===false)return {error:'missing'};
      if(action==='explore')return {ok:await explore(dir.file)};
      if(action==='create'){
        if(!valid(name))return {error:'invalid'};
        await fs.mkdir(path.join(dir.file,name));return {ok:true};
      }
      if(!carry)return {error:'missing'};
    }else if(!rows)return {error:'missing'};
    if(action==='zip'||action==='unzip'){
      if(!destination||at!==destination||!dir?.file||!(await current(dir)).isDirectory()||
         !rows||carry||offer||!valid(name))return {error:'invalid'};
      for(const row of rows)await current(row);
      if(!focused())return {error:'focus'};
      const archive=require('./file-archives.cjs');
      const options={check,valid};
      if(action==='zip')return archive.pack(rows,dir.file,/\.zip$/i.test(name)?name:name+'.zip',options);
      if(rows.length!==1||rows[0].type==='folder')return {error:'invalid'};
      return archive.unpack(rows[0],dir.file,name,options);
    }
    if(action==='pin'){
      if(rows.length!==1||!pin)return {error:'missing'};
      await current(rows[0]);
      if(!focused())return {error:'focus'};
      return pin(rows[0].file);
    }
    if(action==='share'){
      if(rows.length>48||rows.some(r=>r.type==='folder'))return {error:'limit'};
      for(const row of rows)await current(row);
      return {ok:await share('share',rows.map(r=>r.file))};
    }
    if(['open','open-with','notepad','rename'].includes(action)){
      if(rows.length!==1)return {error:'missing'};
      const r=rows[0];await current(r);
      if(action!=='rename'){
        if(r.type==='folder')return {error:'format'};
        const picker=action!=='open'||kind(r.file)==='file';
        if(picker&&!openWith)return {error:'format'};
        if(!focused())return {error:'focus'};
        const ok=picker?await openWith(r.file,action==='open'?'open-with':action):await open(r.file);
        if(ok)library?.remember(r.file);
        return {ok};
      }
      if(!valid(name))return {error:'invalid'};
      const to=path.join(path.dirname(r.file),name);
      if(r.file===to)return {ok:true};
      if(to.toLowerCase()!==r.file.toLowerCase()&&await fs.lstat(to).catch(e=>{if(e.code!=='ENOENT')throw e}))return {error:'exists'};
      if(!await op('rename',r.file,to))return {ok:false};
      const warning=await updateLinks([{from:r.file,to}]);
      return {ok:true,warning};
    }
    if(action!=='place'&&action!=='trash')return {error:'invalid'};
    const job=action==='place'?carry:{action,rows};
    const failed=[],changes=[];let reason,done=0;
    for(const [index,r] of job.rows.entries()){
      if(stopped){reason='cancelled';failed.push(r);continue}
      const track=job.action==='copy'&&r.type!=='folder';
      const step={action:job.action,index,done,total:job.rows.length,name:path.basename(r.file),percent:track?0:null};
      progress?.(step);
      try{
        await current(r);
        if(stopped){reason='cancelled';failed.push(r);continue}
        if(action==='trash')await trash(r.file);
        else{
          await current(dir);
          const rel=path.relative(r.file,dir.file);
          if(!rel||r.type==='folder'&&!rel.startsWith('..\\')&&rel!=='..'&&!path.isAbsolute(rel)){reason='nested';failed.push(r);continue}
          const dest=path.join(dir.file,path.basename(r.file));
          if(await fs.lstat(dest).catch(e=>{if(e.code!=='ENOENT')throw e})){reason='exists';failed.push(r);continue}
          if(stopped){reason='cancelled';failed.push(r);continue}
          const result=await op(job.action,r.file,dir.file,track?{
            watch:abort=>{cancelCopy=abort;if(stopped)abort()},
            update:percent=>{if(!stopped)progress?.({...step,percent})}
          }:null);
          if(typeof result==='string'){reason=result;failed.push(r);continue}
          if(!result)throw Error('transfer');
        }
        if(action==='trash')changes.push({from:r.file});
        else if(job.action==='move')changes.push({from:r.file,to:path.join(dir.file,path.basename(r.file))});
        done++;
      }catch(e){reason=code(e);failed.push(r)}finally{cancelCopy=null}
    }
    if(action==='place')carry=failed.length?{action:job.action,rows:failed}:null;
    const warning=await updateLinks(changes);
    if(received&&done)received.finish?.(job.action);
    return {ok:!failed.length,done,failed:failed.length,error:reason,warning};
  }
  async function updateLinks(changes){
    if(!changes.length)return;
    const paths=changes.filter(c=>c.to);
    let warning;
    try{await stars?.relocate(changes)}catch{warning='favorites'}
    if(moved&&paths.length){
      try{if(!await moved(paths))warning='shortcuts'}catch{warning='shortcuts'}
    }
    return warning;
  }
  function decline(id){if(offer&&id===offer.id)offer=null}
  // Visible files only. Never accept a path or file type from the renderer.
  let previews=0;
  async function preview(id){
    const row=entries.get(id);
    if(!thumbnail||!row?.file||!['photo','video'].includes(row.type)||previews>=3)return null;
    previews++;
    try{
      await current(row);
      if(entries.get(id)!==row||kind(row.file)!==row.type)return null;
      const data=await thumbnail(row.file);
      return entries.get(id)===row?data:null;
    }catch{return null}finally{previews--}
  }
  let paging;
  async function request(msg){
    if(msg?.action==='preview')return preview(msg.at);
    if(msg?.action==='column')return column(msg.at);
    if(msg?.action==='cancel'){stop();return {ok:true}}
    if(paging)await paging;
    if(!msg||busy)return {error:'busy'};
    if(msg.action==='more'){
      paging=apply(msg).catch(e=>({error:code(e)})).finally(()=>{paging=null});
      return paging;
    }
    busy=true;stopped=false;
    try{return await apply(msg)}catch(e){return {error:code(e)}}finally{busy=false}
  }
  // Private hand-off between services. Neither renderer supplies paths or stamps.
  function receive(rows,finish,hit){
    if(!destination||offer||busy||carry||!rows?.length||hit&&hit.at!==destination)return null;
    const base=entries.get(destination);
    const child=hit?.target==null?null:childOf(base,hit.target);
    if(hit?.target!=null&&!child)return null;
    const dir=child||base;
    const folder=dir.file.toLowerCase();
    if(rows.every(row=>path.dirname(row.file).toLowerCase()===folder)||
       rows.some(row=>row.type==='folder'&&(folder===row.file.toLowerCase()||folder.startsWith(row.file.toLowerCase()+'\\'))))return null;
    offer={id:randomUUID(),rows,finish,child};
    return {id:offer.id,at:destination,count:rows.length,name:path.basename(rows[0].file),
      ...(child?{folder:path.basename(child.file)}:{})};
  }
  return {request,receive,decline,busy:()=>busy||!!paging,stop};
};
