const fs=require('node:fs/promises'),path=require('node:path').win32;

// Search only beneath the folder explicitly selected in Files. Do not follow
// junctions or symbolic links, and bound work on large directory trees.
async function searchTree(root,query,{check,visible,now=Date.now,limit=500,visitedLimit=20000,deadline=2500}){
  const term=query.trim().toLocaleLowerCase(),queue=[root],items=[];
  if(!term)return {items,limited:false};
  const start=now();
  let visited=0,limited=false;
  for(let i=0;i<queue.length;i++){
    if(now()-start>=deadline||visited>=visitedLimit||items.length>=limit){limited=true;break;}
    const dir=queue[i];
    try{
      if(!(await check(dir)).isDirectory())continue;
      const children=await fs.readdir(dir,{withFileTypes:true});
      for(const child of children){
        if(++visited>visitedLimit||items.length>=limit||now()-start>=deadline){limited=true;break;}
        if(!visible(child)||child.isSymbolicLink()||!child.isDirectory()&&!child.isFile())continue;
        const file=path.join(dir,child.name);
        if(child.isDirectory())queue.push(file);
        if(!child.name.toLocaleLowerCase().includes(term))continue;
        const st=await check(file).catch(()=>null);
        if(st&&!st.isSymbolicLink()&&(st.isDirectory()||st.isFile()))items.push({file,st});
      }
      if(limited)break;
    }catch{ /* An inaccessible folder does not stop the rest of the search. */ }
  }
  return {items,limited};
}
module.exports={searchTree};
