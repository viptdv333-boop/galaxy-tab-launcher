import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {suppressRelease} from './usePanelSwipe';
import {copyToHome,isGroup,moveShortcut} from './folders';

// Identical app shortcuts on this page represent the same app. Move the
// existing one when merging so dragging it onto a neighbour cannot clone it.
export function placement(pages,page,item,index,combine){
  const slots=pages[page];
  if(!slots||index<0||index>=slots.length)return;
  const dest=slots[index];
  if(dest!==null&&!combine)return;
  if(dest!==null&&typeof dest!=='string'&&!isGroup(dest))return;
  const current=slots.findIndex(x=>isGroup(item)?
    isGroup(x)&&x.members.length===item.members.length&&item.members.every((key,i)=>x.members[i]===key):
    x===item.id);
  if(current!==-1&&current!==index&&dest){
    if(slots[current]?.width)return;
    return {pages:moveShortcut(pages,{page,index:current},page,index,true)};
  }
  const result=copyToHome(pages,page,[item],index,combine);
  if(!result||result.page!==page||!result.slots.includes(index))return;
  return result;
}
export default function DockToHome(props){
  const {api,Icon}=props;
  const current=useRef(props),badge=useRef(),position=useRef(''),[item,show]=useState(null);
  useLayoutEffect(()=>{current.current=props});
  useEffect(()=>{
    let trail,cell,timer,side=0,turn;
    const captured=new Set();
    const track=()=>document.querySelector('.homePages > .track');
    const highlight=node=>{
      if(cell===node)return;
      cell?.removeAttribute('data-drop-here');cell=node;
      if(cell)cell.dataset.dropHere='1';
    };
    const finishTurn=()=>{
      if(turn&&!turn.done)current.current.snapBack(turn.track);
      turn=null;
    };
    const end=()=>{
      finishTurn();
      clearTimeout(timer);side=0;trail=null;highlight(null);show(null);
    };
    function pageEdge(dir){
      if(dir===side)return;
      clearTimeout(timer);side=dir;
      if(dir)timer=setTimeout(()=>{
        const {pages,page,setPage,direction,disabled,locked}=current.current;
        if(!trail||disabled||locked||pages.length<2)return;
        highlight(null);direction.current=dir;
        setPage((page+dir+pages.length)%pages.length);
        side=0;pageEdge(dir);
      },650);
    }
    // The first contact belongs to another window. The second can land
    // directly here, or on the transparent folder sheet above this grid.
    function pan(phase,id,x,y){
      const {pages,page,disabled,locked,direction,setPage,followFinger,snapBack}=current.current;
      if(!trail?.app||trail.ignore||disabled||locked||pages.length<2)return finishTurn();
      const jump=(to,dir)=>{
        turn.done=true;direction.current=dir;
        flushSync(()=>setPage(to));
      };
      if(phase==='pan-start'){
        if(turn)return;
        pageEdge(0);highlight(null);
        turn={id,x,y,track:track()};
        const dots=Array.from(document.querySelectorAll('.pages button:not(.homeFinder)'));
        const to=dots.findIndex(btn=>{
          const r=btn.getBoundingClientRect();
          return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
        });
        if(to>=0&&to<pages.length&&to!==page)jump(to,Math.sign(to-page));
        return;
      }
      if(turn?.id!==id)return;
      if(phase==='pan-end'||phase==='pan-cancel')return finishTurn();
      if(turn.done||!turn.track)return;
      const dx=x-turn.x,dy=y-turn.y;
      if(Math.abs(dx)<Math.max(10,Math.abs(dy)*1.3)){snapBack(turn.track);return;}
      followFinger(turn.track,dx);
      if(Math.abs(dx)>=Math.min(112,innerWidth*.12)){
        const dir=dx<0?1:-1;
        jump((page+dir+pages.length)%pages.length,dir);
      }
    }
    const gestures={pointerdown:'pan-start',pointermove:'pan-move',pointerup:'pan-end',pointercancel:'pan-cancel',lostpointercapture:'pan-cancel'};
    function touch(e){
      const id=e.pointerId,phase=gestures[e.type];
      if(phase==='pan-start'){
        if(!trail?.app||trail.ignore||current.current.disabled||current.current.locked||e.pointerType!=='touch')return;
        captured.add(id);
        e.target.setPointerCapture?.(id);
      }
      if(!captured.has(id))return;
      e.stopImmediatePropagation();if(e.cancelable)e.preventDefault();
      if(phase==='pan-end'||phase==='pan-cancel'){captured.delete(id);suppressRelease();}
      pan(phase,id,e.clientX,e.clientY);
    }
    function receive({token,phase,key,x,y,bottom,commandFrom,folderFrom}){
      if(phase==='cancel'){if(trail?.token===token)end();return;}
      if(phase?.startsWith('pan-')){
        if(trail?.token===token)pan(phase,'sheet',x,y);
        return;
      }
      const {disabled,locked,notify,dock,resolve,pages,page,save,showFolder}=current.current;
      if(phase==='drop'&&trail?.token!==token)return;
      const source=commandFrom||folderFrom||key;
      const row=dock.find(v=>v.appKey===source);
      const member=folderFrom&&row?.children?.find(a=>a.id===key);
      if(trail?.token!==token){
        end();
        trail={token};
        if(locked&&!disabled)notify('Расположение закреплено в настройках главного экрана');
        if(disabled||locked||!row||row.missing){trail.ignore=true;return;}
        const app=folderFrom?(member?.parts?member:resolve(key)):commandFrom?resolve(key):row.members?resolve({...row,id:key}):row.parts?{...row,id:key}:resolve(row.baseKey||key);
        if(!app||commandFrom&&(!app.command||app.owner!==(row.baseKey||row.appKey))){trail.ignore=true;return;}
        trail.app=app;show(app);
      }
      if(disabled||locked||trail.ignore||!row||folderFrom&&(!member||member.missing)){
        trail.ignore=true;pageEdge(0);highlight(null);show(null);
        if(phase==='drop'){end();if(!commandFrom)api.homePlaced(token,false);}
        return;
      }
      const within=x>=0&&x<innerWidth&&y>=0&&y<bottom;
      const dir=within&&y>40&&y<bottom-40&&pages.length>1?(x<24?-1:x>innerWidth-24?1:0):0;
      if(phase==='drop'){
        finishTurn();
        // The other hand may let go during the page animation. Resolve
        // against the final grid, never the slide still moving out.
        track()?.getAnimations?.().forEach(a=>a.finish());
      }
      pageEdge(turn?0:dir);
      const hit=within&&!dir?document.elementFromPoint(x,y):null;
      const node=hit?.closest('.homePages [data-cell]');
      const index=node?Number(node.dataset.cell):-1;
      const dest=pages[page]?.[index];
      const combine=!!(dest&&resolve(dest)&&hit?.closest('.tile,.expandedFolder'));
      highlight(dest===null||combine?node:null);
      position.current='translate3d('+x+'px,'+y+'px,0)';
      if(badge.current)badge.current.style.transform=position.current;
      if(phase!=='drop')return;
      let ok=false;
      try{
        const result=cell&&placement(pages,page,trail.app,index,combine);
        if(result){
          if(result.pages!==pages)save(result.pages);
          if(result.created)showFolder({id:result.created,drawer:false});
          ok=true;
        }
      }catch{notify('Не удалось сохранить ярлык');}
      finally{end();if(!commandFrom)api.homePlaced(token,ok);}
    }
    const off=api.listen(data=>{if(data?.homeDrop)receive(data.homeDrop)});
    const reset=()=>{if(trail)end()};
    for(const evt in gestures)window.addEventListener(evt,touch,true);
    window.addEventListener('resize',reset);
    return ()=>{
      off?.();clearTimeout(timer);highlight(null);
      for(const evt in gestures)window.removeEventListener(evt,touch,true);
      window.removeEventListener('resize',reset);
    };
  },[api]);
  return item?<div className="dragBadge dockLift" aria-hidden="true" ref={badge} style={{transform:position.current}}><Icon app={item}/></div>:null;
}
