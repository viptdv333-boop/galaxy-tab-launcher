// No app names, paths, titles or reusable window handles are stored.
// When Windows cannot supply an instance token, keep the lock in memory only.
const storageKey='tablet.keptWindows';
const token=w=>typeof w?.windowToken==='string'&&/^[a-f0-9]{64}$/.test(w.windowToken)?w.windowToken:null;
const stored=new Set();
try{
  const list=JSON.parse(localStorage.getItem(storageKey)||'[]');
  if(Array.isArray(list))for(const key of list.slice(-256))if(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key))stored.add(key);
}catch{}
const temporary=new Set();
export const protectedIds=new Set();
export function syncKept(list){
  const before=new Set(protectedIds);
  const live=new Set(list.map(w=>w.id));
  for(const id of temporary)if(!live.has(id))temporary.delete(id);
  protectedIds.clear();
  for(const w of list){
    const key=token(w);
    if(key?stored.has(key):temporary.has(w.id))protectedIds.add(w.id);
    if(key)temporary.delete(w.id);
  }
  return before.size!==protectedIds.size||[...protectedIds].some(id=>!before.has(id));
}
export function keepWindow(w,enable){
  const key=token(w);
  if(enable)protectedIds.add(w.id);else protectedIds.delete(w.id);
  temporary.delete(w.id);
  if(!key){
    if(enable)temporary.add(w.id);
    return false;
  }
  if(enable)stored.add(key);else stored.delete(key);
  try{
    localStorage.setItem(storageKey,JSON.stringify([...stored].slice(-256)));
    return true;
  }catch{return false}
}
