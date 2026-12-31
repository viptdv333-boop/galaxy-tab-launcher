import {focusShortcut,moveShortcutFocus} from './shortcutKeys.mjs';
import {createPageWheel} from './pageWheel.mjs';
import {liftDelay} from './touchTiming.mjs';
import React,{useRef,useState,useLayoutEffect,useImperativeHandle} from 'react';
import {suppressRelease} from './usePanelSwipe';

// Keep all pages mounted so that the original pointer stays captured when
// a held shortcut crosses a page boundary. No changes to members until drop.
export function FolderPages({lastPage,pager,cols,items,render}){
  const size=cols*4,count=Math.max(1,Math.ceil(items.length/size));
  const [index,setIndex]=useState(lastPage.current),page=Math.min(index,count-1);
  const rail=useRef(),edge=useRef(0),timer=useRef(),wheel=useRef(null),touch=useRef(),dots=useRef();
  if(!wheel.current)wheel.current=createPageWheel();
  const at=useRef(0),shifted=useRef(null),snapping=useRef(null);
  const stop=()=>{clearTimeout(timer.current);edge.current=0};
  const position=(offset=0,smooth=true,physical=at.current)=>{
    const el=rail.current;
    if(!el)return;
    el.style.transition=smooth?'':'none';
    el.style.transform='translate3d(calc('+(-physical*100)+'% + '+offset+'px),0,0)';
  };
  // At a seam, slide the opposite page beside the finger. Keep the actual
  // tile nodes in DOM order so a held item retains its pointer and identity.
  const stage=physical=>{
    const node=physical<0?rail.current.lastElementChild:physical>=count?rail.current.firstElementChild:null;
    if(shifted.current===node)return;
    if(shifted.current)shifted.current.style.transform='';
    shifted.current=node;
    if(node)node.style.transform='translateX('+(physical<0?-count:count)*100+'%)';
  };
  const settle=()=>{
    clearTimeout(snapping.current);snapping.current=null;
    stage(at.current);position(0,false);
  };
  const animateTo=physical=>{
    position(0,true,physical);
    if(!shifted.current)return;
    // Reduced motion and an already fully dragged rail may have no transition.
    if(!rail.current.getAnimations().length){settle();return}
    snapping.current=setTimeout(settle,310);
  };
  const go=n=>{
    if(count<2)return;
    if(snapping.current)settle();
    if(count>2&&Math.abs(n-at.current)===count-1)n=at.current+(n===0?1:-1);
    stage(n);
    if(shifted.current)rail.current.getBoundingClientRect();
    at.current=(n+count)%count;
    animateTo(n);setIndex(at.current);
  };
  useLayoutEffect(()=>{
    stop();touch.current=null;at.current=page;settle();
    if(index!==page)setIndex(page);
    return ()=>{stop();clearTimeout(snapping.current)};
  },[count,cols]);
  useLayoutEffect(()=>{
    lastPage.current=page;
    const el=dots.current,btn=el?.children[page];
    if(el&&btn)el.scrollLeft=btn.offsetLeft+(btn.offsetWidth-el.clientWidth)/2;
  },[page,count]);
  const pan=dx=>{
    if(count<2)return;
    if(snapping.current)settle();
    const limit=rail.current.clientWidth;
    stage(at.current-Math.sign(dx));
    position(Math.min(limit,Math.max(-limit,dx)),false);
  };
  const finish=(dx=0,dy=0)=>{
    if(Math.abs(dx)>Math.max(40,Math.abs(dy)*1.15))go(at.current-Math.sign(dx));
    else animateTo(at.current);
  };
  const hover=(x,y)=>{
    if(count<2)return;
    const r=rail.current.parentElement.getBoundingClientRect();
    const dir=y<r.top||y>r.bottom?0:x<r.left+30?-1:x>r.right-30?1:0;
    if(dir===edge.current)return;
    stop();edge.current=dir;
    if(!dir)return;
    // An unmoving finger can visit each other page at most once.
    let left=count-1;
    const turn=()=>{
      if(edge.current!==dir)return;
      go(at.current+dir);
      if(--left>0)timer.current=setTimeout(turn,820);
    };
    timer.current=setTimeout(turn,455);
  };
  const second=(t,e)=>{
    if(t.done)return;
    const dx=e.clientX-t.x,dy=e.clientY-t.y;
    if(Math.abs(dx)<Math.max(10,Math.abs(dy)*1.3)){pan(0);return}
    pan(dx);
    if(Math.abs(dx)>76){t.done=true;finish(dx,dy)}
  };
  useImperativeHandle(pager,()=>({second,finish,hover,stop,count,settle(){stop();settle()}}));
  const start=e=>{
    if(e.pointerType!=='touch'||e.isPrimary===false||count<2)return;
    if(snapping.current)settle();
    touch.current={id:e.pointerId,x:e.clientX,y:e.clientY,time:Date.now(),delay:liftDelay(),tile:!!e.target.closest('.tile')};
  };
  const track=e=>{
    const s=touch.current;
    if(!s||s.id!==e.pointerId)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(!s.swipe){
      if(s.tile&&Date.now()-s.time>=s.delay){touch.current=null;return}
      if(Math.hypot(dx,dy)<12)return;
      s.swipe=true;suppressRelease();
    }
    pan(Math.abs(dx)>Math.abs(dy)?dx:0);
  };
  const end=e=>{
    const s=touch.current;
    if(!s||s.id!==e.pointerId)return;
    touch.current=null;
    if(!s.swipe)return;
    if(e.type==='pointerup')finish(e.clientX-s.x,e.clientY-s.y);
    else finish();
    suppressRelease();e.stopPropagation();
  };
  return <div className="folderSlides" style={{'--folderCols':cols,'--folderRows':Math.max(1,Math.min(4,Math.ceil(items.length/cols)))}}
    onWheel={e=>{
      e.stopPropagation();const turn=wheel.current(e);
      if(turn)go(at.current+turn);
    }} onKeyDown={e=>{
      if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing)return;
      if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();
        const buttons=()=>Array.from(rail.current?.children[at.current]?.querySelectorAll('button[data-app]')||[]);
        moveShortcutFocus(buttons(),e.key,sign=>{
          go(at.current+sign);
          requestAnimationFrame(()=>focusShortcut(buttons().at(sign>0?0:-1)));
        });
      }
    }}>
    <div className="folderWindow" onPointerDownCapture={start} onPointerMoveCapture={track}
      onPointerUpCapture={end} onPointerCancelCapture={end}>
      <div className="folderRail" ref={rail} onTransitionEnd={e=>{
        if(e.target===rail.current&&e.propertyName==='transform'&&snapping.current)settle();
      }}>
        {Array.from({length:count},(_,n)=><div className="folderGrid" key={n} aria-hidden={n!==page}
          role="group" aria-label={'Страница '+(n+1)+' из '+count} inert={n!==page?true:undefined}>
          {items.slice(size*n,size*(n+1)).map(render)}
        </div>)}
      </div>
    </div>
    {count>1&&<div className="folderDots" ref={dots}>{Array.from({length:count},(_,n)=>
      <button key={n} aria-label={'Страница папки '+(n+1)} aria-current={n===page?'page':undefined}
        onPointerUp={e=>{
          if(e.pointerType==='touch'&&e.isPrimary&&e.currentTarget.contains(document.elementFromPoint(e.clientX,e.clientY))){
            suppressRelease();go(n);
          }
        }} onClick={()=>go(n)}><i/></button>)}</div>}
  </div>;
}

export function reorderFolder(members,key,hit,e,picked){
  if(!hit?.closest('.folderGrid[aria-hidden="false"]')||!members.includes(key))return;
  const dest=hit.closest('.tile')?.dataset.app;
  // Empty cells on the last page append. Gaps between full rows do nothing.
  const page=hit.closest('.folderGrid');
  const last=page.lastElementChild;
  if(!dest){
    if(!last||page.nextElementSibling)return;
    const r=last.getBoundingClientRect();
    if(e.clientY<r.top||e.clientY<=r.bottom&&e.clientX<r.right)return;
  }
  const to=dest?members.indexOf(dest):members.indexOf(last.dataset.app);
  if(to<0||members[to]===key)return;
  if(picked?.length>1){
    if(dest&&picked.includes(dest)||picked.some(k=>!members.includes(k)))return;
    const next=members.filter(k=>!picked.includes(k));
    const pos=dest?next.indexOf(dest)+(members.indexOf(key)<to?1:0):next.length;
    next.splice(pos,0,key,...picked.filter(k=>k!==key));
    return next;
  }
  const next=members.slice();
  next.splice(next.indexOf(key),1);next.splice(to,0,key);
  return next;
}
