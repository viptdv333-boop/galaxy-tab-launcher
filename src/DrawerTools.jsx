import React,{useState} from 'react';
import {EllipsisVertical,Check,ArrowDownAZ,CheckCheck,ChevronLeft,FolderPlus,EyeOff,Plus,X,Grip,Search} from 'lucide-react';
import {sortDrawer,reorderDrawer} from './drawerOrder.mjs';
import './drawer-tools.css';

function initial(){
  let v;
  try{v=JSON.parse(localStorage.getItem('tablet.drawerOrder'));}catch{}
  const order=Array.isArray(v?.order)?[...new Set(v.order.filter(k=>typeof k==='string'))]:[];
  return {alpha:v?.alpha===true,order};
}
export function useDrawerTools(){
  const [style,set]=useState(initial),[menu,show]=useState('');
  const [selection,choose]=useState(null);
  const stop=()=>{show('');choose(null);};
  const back=()=>{
    if(menu){show(menu==='sort'?'more':(menu==='clearFinderSettings'||menu==='finderSources')?'finder':'');return true;}
    if(selection){choose(null);return true;}
    return false;
  };
  const select=(ids=[])=>{choose(ids);show('');};
  const toggle=a=>choose(ids=>ids.includes(a.id)?ids.filter(k=>k!==a.id):[...ids,a.id]);
  const save=next=>{localStorage.setItem('tablet.drawerOrder',JSON.stringify(next));set(next);};
  const sort=alpha=>{save({...style,alpha});show('');};
  const move=(items,sources,dest,after)=>{
    const next=reorderDrawer(style.order,items,sources,dest,after);
    if(!next)return;
    save({alpha:false,order:next});
  };
  const positionExtracted=(items,folder,key,target,side,removed)=>{
    if(style.alpha||!side||!folder||!items.some(i=>i.id===target))return;
    const keys=Array.isArray(key)?key:[key];
    const rest=folder.members.filter(id=>!(removed||keys).includes(id));
    const replacement=rest.length>1?folder.id:rest[0];
    const order=items.flatMap(item=>{
      const current=item.id===folder.id?replacement:item.id;
      if(item.id!==target)return current?[current]:[];
      if(!current||side==='replace')return keys;
      return side==='before'?[...keys,current]:[current,...keys];
    });
    // Keep hidden app positions while replacing a dissolved folder with its last member.
    const occupied=new Set(order);
    occupied.add(folder.id);
    if(side==='replace')occupied.add(target);
    let j=0;
    const saved=style.order.map(k=>occupied.has(k)?order[j++]:k).filter(Boolean);
    save({alpha:false,order:saved.concat(order.slice(j))});
  };
  const replaceOrder=order=>save({...style,order});
  return {style,menu,show,selection,stop,back,sort,move,positionExtracted,select,toggle,replaceOrder};
}
export {sortDrawer};
export function MoreApps({tools,hide,order,allowSelection,options}){
  const {menu,show,select,style}=tools;
  return <>
    <button className="drawerMore" aria-label="Дополнительно" aria-haspopup="menu" aria-expanded={!!menu}
      onClick={()=>show('more')}><EllipsisVertical size={22}/></button>
    {(menu==='more'||menu==='sort')&&<div className="drawerBackdrop" onClick={()=>show('')}>
      <div className="drawerActions glass" role="menu" onClick={e=>e.stopPropagation()}>
        {menu==='sort'?<>
          <button className="drawerTitle" onClick={()=>show('more')}><ChevronLeft/>Сортировка</button>
          <button role="menuitemradio" aria-checked={!style.alpha} data-sort="custom" onClick={()=>order(false)}><Grip/>Особый порядок{!style.alpha&&<Check/>}</button>
          <button role="menuitemradio" aria-checked={style.alpha} data-sort="alpha" onClick={()=>order(true)}><ArrowDownAZ/>По алфавиту{style.alpha&&<Check/>}</button>
        </>:<>
          {allowSelection&&<button data-pick onClick={()=>select()}><CheckCheck/>Выбрать</button>}
          <button data-order onClick={()=>show('sort')}><ArrowDownAZ/>Сортировка</button>
          <button data-finder onClick={options}><Search/>Настройки поиска</button>
          <button data-conceal onClick={hide}><EyeOff/>Скрыть приложения</button>
        </>}
      </div>
    </div>}
  </>;
}
export function DrawerSelection({tools,apply,canGroup,locked}){
  const n=tools.selection.length;
  return <div className="drawerBatch" role="toolbar" aria-label="Выбранные приложения">
    <button aria-label="Отмена" onClick={tools.stop}><X/></button>
    <b>Выбрано {n}</b>
    <button data-add-home disabled={!n||locked} onClick={()=>apply('home')}><Plus/><span>На главный экран</span></button>
    <button data-add-group disabled={!canGroup} onClick={()=>apply('folder')}><FolderPlus/><span>Создать папку</span></button>
    <button data-add-hidden disabled={!n} onClick={()=>apply('hide')}><EyeOff/><span>Скрыть</span></button>
  </div>;
}
