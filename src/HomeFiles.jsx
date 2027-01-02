import React,{useEffect,useRef,useState} from 'react';
import {canRunAs} from './fileActions.mjs';
import {Shield,AppWindow,Folder,FileText,FileImage,Film,Music,FileSpreadsheet,Presentation,FileArchive,FilePlus2,FolderPlus,Copy,Share2,Trash2} from 'lucide-react';
import {screenKey} from './homeMode.mjs';

const key='tablet.fileLinks';
const valid=id=>typeof id==='string'&&/^file:[a-f0-9]{64}$/.test(id);
export const includesFile=item=>valid(item?.id||item)||!!item?.members?.some(valid);
// A slot belongs to the layout. Its encrypted target can move independently.
export const fileSlot=link=>link.slot||link.id;
function freshSlot(){
  return 'file:'+Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
}
function load(){
  try{
    return JSON.parse(localStorage.getItem(key)||'[]').filter(t=>valid(t?.id)&&(!t.slot||valid(t.slot))&&typeof t.name==='string'&&typeof t.token==='string');
  }catch{return []}
}
export function useFileTiles(enabled,add,pin){
  const [links,setLinks]=useState(()=>enabled?load():[]);
  const pinHandler=useRef();
  pinHandler.current=pin;
  useEffect(()=>{
    if(enabled)return window.androidShell?.onFilePin?.(item=>valid(item?.id)&&pinHandler.current?.(item));
  },[enabled]);
  const receive=useRef();
  receive.current=add;
  useEffect(()=>{
    if(enabled)return window.androidShell?.onHomeFileDrop?.((result,at)=>receive.current(result,at));
  },[enabled]);
  const current=useRef(links);
  const commit=next=>{
    localStorage.setItem(key,JSON.stringify(next));
    current.current=next;setLinks(next);
  };
  useEffect(()=>{
    if(enabled)return window.androidShell?.onFileChange?.(()=>current.current,patches=>{
      if(!patches.length)return true;
      const byToken=new Map(patches.map(p=>[p.before,p]));
      let available=true;
      const next=current.current.map(link=>{
        const patch=byToken.get(link.token);
        if(!patch||patch.id!==link.id||!valid(patch.next?.id))return link;
        if(patch.next.unavailable)available=false;
        return {...patch.next,slot:fileSlot(link)};
      });
      commit(next);
      return available;
    });
  },[enabled]);
  function remember(items){
    const next=new Map(current.current.map(link=>[fileSlot(link),link]));
    const slots=new Map(current.current.map(link=>[link.id,fileSlot(link)]));
    const placements=items.map(item=>{
      const slot=slots.get(item.id)||(next.has(item.id)?freshSlot():item.id);
      next.set(slot,slot===item.id?item:{...item,slot});
      slots.set(item.id,slot);
      return {...item,id:slot};
    });
    commit([...next.values()]);
    return placements;
  }
  // Undo can still put a link back. Only forget a protected target once it
  // disappears from both independent Home layouts and the undo snapshot.
  function prune(undo){
    if(!enabled||!links.length)return;
    try{
      const ids=new Set([false,true].flatMap(only=>JSON.parse(localStorage.getItem(screenKey(only,'pages'))||'[]'))
        .concat(undo||[]).flatMap(page=>page.flatMap(slot=>slot?.members||[slot])));
      const next=current.current.filter(t=>ids.has(fileSlot(t)));
      if(next.length!==current.current.length)commit(next);
    }catch{}
  }
  const find=slot=>current.current.find(t=>fileSlot(t)===slot);
  const open=(app,action)=>window.androidShell.openHomeFile(find(app.id),action);
  return {links,find,remember,open,prune};
}

const icons={folder:Folder,photo:FileImage,music:Music,video:Film,sheet:FileSpreadsheet,slides:Presentation,archive:FileArchive};
export function FileTile({type}){
  const Glyph=icons[type]||FileText;
  return <span className="symbol fileTile" data-file={type}><Glyph size="59%" strokeWidth={1.8}/>
    {type!=='folder'&&<span><Folder size="70%" fill="white" strokeWidth={1}/></span>}
  </span>;
}
export function FileChoices({choose}){
  return <>
    <button data-add-file="file" onClick={()=>choose('file')}><FilePlus2 size={19}/>Файл на главный экран</button>
    <button data-add-file="folder" onClick={()=>choose('folder')}><FolderPlus size={19}/>Папка на главный экран</button>
  </>;
}

export function FileActions({items,run}){
  if(!items.length||items.length>48||!items.every(t=>t?.homeFile))return null;
  return <>
    {items.length===1&&items[0].homeFile!=='folder'&&<>
      {canRunAs(items[0].name)&&<button data-file-action="runas" onClick={()=>run('runas',items)}><Shield size={19}/>Запуск от имени администратора</button>}
      <button data-file-action="open-with" onClick={()=>run('open-with',items)}><AppWindow size={19}/>Открыть с помощью</button>
    </>}
    {items.length===1&&items[0].homeFile!=='folder'&&<button data-file-action="trash" onClick={()=>run('trash',items)}><Trash2 size={19}/>Удалить файл</button>}
    <button data-file-action="copy"  onClick={()=>run('copy',items)}><Copy size={19}/>Копировать</button>
    {items.every(t=>t.homeFile!=='folder')&&<button data-file-action="share" onClick={()=>run('share',items)}><Share2 size={19}/>Поделиться</button>}
  </>;
}
