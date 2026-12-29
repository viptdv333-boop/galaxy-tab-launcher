let format=true;
const subs=new Set();
export const is24=()=>format;
export const subscribeClock=fn=>{subs.add(fn);return ()=>subs.delete(fn)};
export function setClock(value){
  if(typeof value!=='boolean'||value===format)return;
  format=value;
  for(const fn of subs)fn();
}
const pad=n=>String(n).padStart(2,'0');
export function clockLabel(n,h24=format){
  const h=Math.floor(n/60)%24;
  return (h24?pad(h):h%12||12)+':'+pad(n%60)+(h24?'':h<12?' AM':' PM');
}
export const clock=d=>clockLabel(d.getHours()*60+d.getMinutes());
