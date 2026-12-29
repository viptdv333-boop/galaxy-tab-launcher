import {formatLocale} from './locale-format.mjs';
export const total=row=>row.rx+row.tx;
const blank=()=>({rx:0,tx:0});
const add=(a,b)=>{a.rx+=b.rx;a.tx+=b.tx};
const safe=row=>[row?.rx,row?.tx].every(n=>Number.isSafeInteger(n)&&n>=0);
export const bytes=n=>{
  const units=['Б','КБ','МБ','ГБ','ТБ','ПБ'];
  let i=0;
  while(n>=1024&&i<units.length-1){i++;n/=1024}
  return n.toLocaleString(formatLocale(),{maximumFractionDigits:n<10?2:1})+' '+units[i];
};
export function summarize(report,days){
  if(!report)return null;
  const {start,end,points,apps}=report;
  const hourly=days===1,slots=[],sums=blank(),known=blank();
  // Construct local calendar boundaries. A DST day can contain 23 or 25 hours.
  for(let at=start;at<end&&slots.length<32;){
    const next=new Date(at);
    if(hourly)next.setTime(at+3600000);else next.setDate(next.getDate()+1);
    slots.push({at,until:+next,...blank()});at=+next;
  }
  const valid=report.available&&Array.isArray(points)&&points.length>0&&points.every(p=>safe(p)&&p.at>=start&&p.at<end);
  if(valid)for(const p of points){
    const slot=slots.find(row=>row.at<=p.at&&p.at<row.until);
    if(slot){add(slot,p);if(total(p)||p.connected)slot.observed=true;}
    add(sums,p);
  }
  const groups=new Map();
  const attributed=report.attributed&&Array.isArray(apps);
  if(attributed)for(const app of apps){
    if(!app.name||!safe(app)||!total(app))continue;
    const key=app.name.toLowerCase();
    if(!groups.has(key))groups.set(key,{key,name:app.name,...blank()});
    add(groups.get(key),app);add(known,app);
  }
  const over=valid&&attributed&&(known.rx>sums.rx||known.tx>sums.tx);
  const rows=[...groups.values()].sort((a,b)=>total(b)-total(a));
  if(attributed&&valid&&!over&&total(sums)>total(known))rows.push({key:null,name:'Без привязки к приложению',rx:sums.rx-known.rx,tx:sums.tx-known.tx});
  return {slots:valid?slots:[],sums:valid?sums:null,rows,over,attributed,hourly};
}
