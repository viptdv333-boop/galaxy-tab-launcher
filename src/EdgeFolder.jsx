import React,{useRef,useState} from 'react';
import {Info,Columns2,PictureInPicture2,Check,ChevronLeft,FolderPlus,FolderOpen,MinusCircle,Pencil,Plus,Search,X,ArrowRightToLine,ArrowLeftToLine} from 'lucide-react';
import {AppActions} from './EdgeTasks.jsx';
import FolderDesign from './FolderDesign';
import {folderColor} from './folderColor.mjs';
import {Badge,colors} from './Organize';
import {useEdgeLift} from './useEdgeLift';
import {extractPin,groupPins,unpack} from './edgeFolders.mjs';

import {WindowPositions} from './WindowPlacement';
export function EdgeActions({menu:{a,y,choosing},p,create,edit,editPair,remove,dismiss,Icon,choose,arrange,third}){
  const single=!a.members&&!a.parts&&!a.missing;
  const pinned=p.items.includes(a.id);
  const inset=Math.min(innerHeight/2,choosing?141:93+(single?54:0)+25*(a.actions?.length||0));
  return <div className="edgeActionCover" onClick={e=>{if(e.currentTarget===e.target)dismiss()}}>
    <section role="menu" aria-label={a.name} className="edgeActions" style={{top:'clamp('+inset+'px,'+y+'px,calc(100% - '+inset+'px))'}}>
      {choosing?<WindowPositions back={()=>choose(false)} arrange={arrange}/>:<>
      <header><Icon app={a}/><strong>{a.name}</strong>
        {single&&<button aria-label="О приложении" role="menuitem" onClick={()=>arrange('details')}><Info/></button>}
      </header>
      {single&&<>
        <button data-place="split" role="menuitem" onClick={()=>choose(true)}><Columns2/>{third?'Добавить третье окно':'Разделить экран'}</button>
        <button data-place="popup" role="menuitem" onClick={()=>arrange('popup')}><PictureInPicture2/>Во всплывающем окне</button>
      </>}
      <AppActions app={a} close={dismiss}/>
      {a.parts&&pinned&&<button role="menuitem" onClick={editPair}><Pencil/>Изменить группу</button>}
      {a.members?<button role="menuitem" onClick={edit}><Pencil/>Изменить папку</button>:
        !a.parts&&!a.missing&&<button role="menuitem" onClick={create}><FolderPlus/>Создать папку</button>}
      {pinned&&<button role="menuitem" onClick={remove}><MinusCircle/>Убрать с панели</button>}
      </>}
    </section>
  </div>;
}

export function EdgeFolder({state,modify,p,apps,entry,Icon,back,change,launch,canSplit,splitAxis,lift,report,keys}){
  const {folder,edit}=state;
  const [q,search]=useState(''),[palette,paint]=useState(false);
  const [design,style]=useState(false);
  const [draft,setDraft]=useState(folder);
  const [sending,pending]=useState(false);
  const busy=useRef(false);
  const blocked=new Set((p.folders||[]).filter(f=>f.id!==folder.id).flatMap(f=>f.members));
  const Arrow=p.left?ArrowLeftToLine:ArrowRightToLine;
  const members=folder.members.map(entry);
  const list=edit?[...members,...apps.filter(a=>!folder.members.includes(a.id)&&!blocked.has(a.id)&&!a.parts&&!a.members)]
    .filter(a=>a.name.toLowerCase().includes(q.trim().toLowerCase())):members;
  const checked=id=>draft.members.includes(id);
  const choose=id=>setDraft(d=>({...d,members:checked(id)?d.members.filter(k=>k!==id):[...d.members,id]}));
  const save=async patch=>{
    if(!patch){report('На панели недостаточно места. Уберите один из ярлыков.');return}
    if(busy.current)return;
    pending(true);busy.current=true;
    if(!await change(patch)){busy.current=false;pending(false)}
  };
  const bind=useEdgeLift({enabled:!edit&&!design&&!sending,canSplit,splitAxis,left:p.left,lift,launch,
    extract:a=>save(extractPin(p,folder,a.id))});
  if(design)return <FolderDesign folder={{...draft,children:draft.members.map(entry)}} Icon={Icon} keys={keys} back={()=>style(false)}
    applyLabel="Готово" save={patch=>{setDraft({...draft,...patch});style(false)}}/>;
  const title=folder.name||'Папка';
  const adjust=()=>modify({...state,edit:true});
  return <section className={'edgeSheet edgeGroup'+(edit?' picking':'')} role="dialog" aria-label={edit?'Изменение папки':title}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
      {edit?<input aria-label="Название папки" placeholder="Название папки" value={draft.name} maxLength={40}
        onPointerDown={keys} onChange={e=>setDraft({...draft,name:e.target.value})}/>:<strong>{title}</strong>}
      {edit?<button aria-label="Цвет папки" aria-expanded={palette} onClick={()=>paint(!palette)}><i style={{background:folderColor(draft.color)}}/></button>:
        <button aria-label="Добавить приложения" onClick={adjust}><Plus/></button>}
      <button aria-label="Закрыть папку" onClick={()=>modify(null)}><X size={21}/></button>
    </header>
    {edit&&palette&&<div className="edgeColors">{colors.map((c,i)=><button key={i} aria-label={'Цвет '+(i+1)} aria-pressed={draft.color===i}
      style={{'--color':c}} onClick={()=>{setDraft({...draft,color:i});paint(false)}}>{draft.color===i&&<Check size={19} color={i===6?'white':'#141826'}/>}</button>)}<button aria-label="Настройки папки" onClick={()=>{paint(false);style(true)}}><i className="rainbow"/></button></div>}
    {edit&&<label className="edgeSearch"><Search size={18}/><input type="search" onPointerDown={keys} placeholder="Поиск" value={q} onChange={e=>search(e.target.value)}/></label>}
    <div className="edgeList">
      {list.map(a=><button key={a.id} data-member={a.id} aria-label={a.name} aria-pressed={edit?checked(a.id):undefined}
        {...bind(a)}
        onClick={()=>edit?choose(a.id):launch(a)}>
        {edit?<Icon app={a}/>:<Badge app={a}><Icon app={a}/></Badge>}
        <span className="edgeMemberName">{a.name}</span>{edit&&checked(a.id)&&<b><Check size={15}/></b>}</button>)}
      {!list.length&&<p>Ничего не найдено</p>}
    </div>
    {edit?<footer>
      <button onClick={back}>Отмена</button>
      <button disabled={draft.members.length<2||sending} onClick={()=>save(groupPins(p,{...draft,name:draft.name.trim()}))}>Готово ({draft.members.length})</button>
    </footer>:<footer>
      <button aria-label="Разобрать папку" onClick={()=>save(unpack(p,folder))}><FolderOpen size={19}/>Разобрать</button>
      <button onClick={adjust}><Pencil size={18}/>Изменить</button>
    </footer>}
    {!edit&&<small><Arrow size={16}/>Чтобы вынести значок, перетащите его на панель</small>}
  </section>;
}
