export const modeKey='tablet.homeOnly';
export const screenKey=(only,name)=>only?'tablet.only.'+name:'tablet.'+name;

// Switch only after the new pages and their geometry are saved. Changes to
// hidden apps, wallpaper, favourites and the installed catalog are global.
export function commitMode(storage,only,{pages,main,joins,orientation,grid}){
  const values={pages,home:main,overflow:joins,layoutGrid:grid,layoutMode:orientation};
  const changes=Object.entries(values).map(([k,v])=>[screenKey(only,k),typeof v==='string'?v:JSON.stringify(v)]);
  changes.push([modeKey,only?'1':'0']);
  const before=[];
  try{
    for(const [key,value] of changes){
      const old=storage.getItem(key);
      if(old===value)continue;
      storage.setItem(key,value);
      before.push([key,old]);
    }
  }catch(err){
    for(const [key,old] of before.reverse()){
      if(old===null)storage.removeItem(key);else storage.setItem(key,old);
    }
    throw err;
  }
}

// A folder already represents all its members. Do not fill its neighbours
// with duplicates or use cells occupied by widgets, hidden apps or app pairs.
export function fillHome(pages,apps){
  const result=pages.map(p=>p.slice());
  const seen=new Set(result.flatMap(p=>p.flatMap(item=>item?.members||[item])).filter(x=>typeof x==='string'));
  let i=0;
  for(const {id} of apps){
    if(!id||seen.has(id))continue;
    seen.add(id);
    while(i<result.length&&!result[i].includes(null))i++;
    if(i===result.length)result.push(Array(result[0].length).fill(null));
    result[i][result[i].indexOf(null)]=id;
  }
  return result;
}
