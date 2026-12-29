// Explicitly saved text only. Nothing is monitored or written to disk.
const {clipboard}=require('electron');
let entries=[];
module.exports=function history(action,id){
  if(action==='list')return entries.map(({id,text})=>({id,preview:text.slice(0,160)}));
  if(action==='save'){
    const text=clipboard.readText();
    if(!text||text.length>100000)return null;
    const old=entries.find(e=>e.text===text);
    const entry=old||{id:require('node:crypto').randomUUID(),text};
    entries=[entry,...entries.filter(e=>e!==entry)].slice(0,20);
  }else if(action==='remove'){
    entries=entries.filter(e=>e.id!==id);
  }else if(action==='clear'){
    entries=[];
  }else if(action==='copy'){
    const entry=entries.find(e=>e.id===id);
    if(!entry)return null;
    clipboard.writeText(entry.text);
  }else return null;
  return entries.map(({id,text})=>({id,preview:text.slice(0,160)}));
};
