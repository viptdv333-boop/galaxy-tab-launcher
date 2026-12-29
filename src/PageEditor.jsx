import {holdDelay,feedbackDelay} from './touchTiming.mjs';
import React,{useRef,useState,useEffect,useLayoutEffect} from 'react';
import {Home,Image,Plus,Settings,Shapes,Trash2} from 'lucide-react';
import {isLargeTile,isWidget} from './layout';
import {WidgetFace} from './Widgets';
import {suppressRelease} from './usePanelSwipe';

// A continuation belongs to the preceding page only while both stay together.
function keepLinks(next,pages,joins){
  return next.map((p,i)=>{
    const old=pages.indexOf(p);
    return i>0&&old>0&&joins[old]===true&&next[i-1]===pages[old-1];
  });
}

function DeletePage({page,cancel,remove}){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const el=ref.current;
    el.showModal();
    el.querySelector('button').focus();
    return ()=>el.close();
  },[]);
  return <dialog ref={ref} className="deletePage" aria-labelledby="deleteQuestion"
    onCancel={e=>{e.preventDefault();cancel()}} onClick={e=>{if(e.target===ref.current)cancel()}}>
    <div>
      <h2 id="deleteQuestion">Удалить страницу {page+1}?</h2>
      <p>С главного экрана исчезнут все ярлыки, папки и виджеты этой страницы. Приложения останутся на компьютере.</p>
      <footer><button onClick={cancel}>Отмена</button><button onClick={remove}>Удалить</button></footer>
    </div>
  </dialog>;
}

const actions=[['appearance',Image,'Обои и стиль'],['widgets',Shapes,'Виджеты'],['desktopSettings',Settings,'Настройки']];

export default function PageEditor({only,pages,page,homeIndex,setPage,commit,joins,empty,locked,resolve,labels,Icon,Pages,editAction,close,flip}){
  const strip=useRef(),gesture=useRef();
  const [destination,mark]=useState(null);
  const [pending,ask]=useState(null),[undo,setUndo]=useState(null);
  const current=pages[page],canRemove=!locked&&pages.length>1;
  const canDelete=canRemove&&(!only||!current.some(k=>typeof k==='string'||k?.members));
  const confirm=canDelete&&pending===current;
  const canUndo=!locked&&undo?.after===pages&&undo.main===homeIndex;
  const add=()=>{if(!locked)commit([...pages,empty()],pages.length,homeIndex,[...pages.map((_,i)=>!!joins[i]),false]);};
  const remove=()=>{
    if(!canDelete)return;
    const next=pages.filter(p=>p!==current),index=Math.min(page,next.length-1);
    const main=homeIndex===page?index:next.indexOf(pages[homeIndex]);
    ask(null);
    if(commit(next,index,main,keepLinks(next,pages,joins)))setUndo({pages,page,homeIndex,joins,after:next,main});
  };
  useEffect(()=>{
    if(!undo)return;
    if(!canUndo){setUndo(null);return;}
    const id=setTimeout(()=>setUndo(null),feedbackDelay(6500));
    return ()=>clearTimeout(id);
  },[undo,canUndo]);
  useEffect(()=>{if(!confirm)ask(null);},[confirm]);
  function reset(){
    const g=gesture.current;
    if(!g)return;
    gesture.current=null;
    if(g.lifted)mark(null);
    clearTimeout(g.hold);clearTimeout(g.edge);
    g.strip.classList.remove('tracking');
    g.strip.style.removeProperty('--pull');
    if(g.lifted)for(const el of g.strip.children){
      el.classList.remove('lifted');el.style.transform='';el.style.transformOrigin='';
    }
  }
  useLayoutEffect(()=>{
    const back=e=>{
      if(confirm||gesture.current){e.preventDefault();ask(null);reset();}
    };
    window.addEventListener('edition-back',back);window.addEventListener('blur',reset);
    return ()=>{reset();window.removeEventListener('edition-back',back);window.removeEventListener('blur',reset);};
  },[page,pages,locked,confirm]);
  function down(e){
    if(e.button!==0||e.isPrimary===false||gesture.current||confirm)return;
    const sheet=e.target.closest('.sheet[data-page]');
    if(!sheet)return;
    const box=sheet.getBoundingClientRect();
    const n=Number(sheet.dataset.page);
    const g=gesture.current={sheet,n,to:n,origin:page,strip:strip.current,x:e.clientX,y:e.clientY,id:e.pointerId};
    sheet.setPointerCapture?.(g.id);
    if(!canRemove)return;
    g.hold=setTimeout(()=>{
      if(gesture.current!==g)return;
      g.lifted=true;mark(g.n);
      g.sheet.style.transformOrigin=(g.x-box.left)+'px '+(g.y-box.top)+'px';
      g.sheet.classList.add('lifted');suppressRelease();
    },holdDelay());
  }
  function position(g,to){
    if(to===g.to)return;
    g.to=to;mark(to);
    // Move the gap beneath the lifted page while keeping that page under the finger.
    g.origin=to;
    for(const el of g.strip.children){
      if(el===g.sheet)continue;
      const i=Number(el.dataset.page);
      const offset=(i>g.n&&i<=to?-1:i<g.n&&i>=to?1:0)+page-g.origin;
      el.style.transform='translateX('+offset*61+'vw)';
    }
  }
  function move(e){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.lifted){
      if(!g.panning&&Math.hypot(dx,dy)<10)return;
      if(!g.panning){
        clearTimeout(g.hold);suppressRelease();g.panning=true;
        g.strip.classList.add('tracking');
      }
      const boundary=page===0&&dx>0||page===pages.length-1&&dx<0;
      g.strip.style.setProperty('--pull',dx*(boundary ? .2 : 1)+'px');
      return;
    }
    g.sheet.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale(.8)';
    const dir=e.clientX<innerWidth*.16?-1:e.clientX>innerWidth*.84?1:0;
    if(dir!==g.dir){
      clearTimeout(g.edge);g.dir=dir;
      if(dir){
        const advance=()=>{
          if(gesture.current!==g||g.dir!==dir)return;
          const to=g.to+dir;
          if(to>=0&&to<pages.length){g.traveled=true;position(g,to);g.edge=setTimeout(advance,550);}
        };
        g.edge=setTimeout(advance,550);
      }
    }
    if(g.traveled)return;
    if(!g.shifted&&Math.abs(dx)>innerWidth*.235){
      const to=g.n+Math.sign(dx);
      if(to>=0&&to<pages.length){position(g,to);g.shifted=true;}
    }else if(g.shifted&&!dir&&Math.abs(dx)<innerWidth*.12){
      position(g,g.n);g.shifted=false;
    }
  }
  function up(e){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    reset();
    if(g.lifted){
      if(!canRemove||g.to===g.n)return;
      const next=pages.slice();
      next.splice(g.to,0,...next.splice(g.n,1));
      commit(next,g.to,next.indexOf(pages[homeIndex]),keepLinks(next,pages,joins));
    }else if(g.panning){
      if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>48)flip(dx>0?-1:1);
    }else if(e.pointerType==='touch'){
      suppressRelease();
      if(g.n===page)close();else setPage(g.n);
    }
  }
  // Windows touch does not always synthesize a click after a drag or a hold.
  const tap=useRef();
  function beginTap(e){
    if(e.pointerType!=='touch'||!e.isPrimary)return;
    const key=e.target.closest('button:not([data-page])');
    tap.current=key&&{key,x:e.clientX,y:e.clientY,id:e.pointerId};
  }
  function endTap(e){
    const t=tap.current;
    if(!t||t.id!==e.pointerId)return;
    tap.current=null;
    if(Math.hypot(e.clientX-t.x,e.clientY-t.y)<15&&document.elementFromPoint(e.clientX,e.clientY)?.closest('button')===t.key)t.key.click();
    suppressRelease();
  }
  return <div style={{display:'contents'}} onPointerDown={beginTap} onPointerUp={endTap} onPointerCancel={()=>{tap.current=null}}>
    <button className="key makeHome" aria-label="Сделать главным" aria-pressed={page===homeIndex}
      disabled={locked} onClick={()=>commit(pages,page,page,joins)}><Home fill={page===homeIndex?'currentColor':'none'}/></button>
    {canDelete&&<button className="key removePage" aria-label="Удалить страницу"
      onClick={()=>current.some(Boolean)?ask(current):remove()}><Trash2/></button>}
    {destination!=null&&<div className="dropPage" role="status">Страница {destination+1} из {pages.length}</div>}
    <div ref={strip} className="strip" style={{'--offset':(-page*61)+'vw'}} onPointerDown={down}
      onPointerMove={move} onPointerUp={up} onPointerCancel={reset} onLostPointerCapture={reset}
      onContextMenu={e=>e.preventDefault()}>
      {pages.map((p,n)=><button key={n} data-page={n} className="sheet" aria-label={'Настроить страницу '+(n+1)}
        aria-current={n===page?'page':undefined} onClick={()=>n===page?close():setPage(n)}>
        {p.map((k,i)=>{
          if(k?.part)return null;
          const app=resolve(k);
          return <span key={i} style={isLargeTile(k)?{gridColumn:'span '+k.width,gridRow:'span '+k.height}:undefined}>
            {isWidget(k)?<WidgetFace w={k}/>:app&&<><Icon app={app}/>{labels&&<small>{app.name}</small>}</>}
          </span>;
        })}
      </button>)}
      {!locked&&<button className="sheet addPanel" aria-label="Добавить экран" onClick={add}><Plus/></button>}
    </div>
    <div className="pageEdit"><Pages index={destination??page} count={pages.length} go={setPage} home={homeIndex}/>
      {!locked&&<button className="key" aria-label="Новая страница" onClick={add}><Plus size={18}/></button>}
    </div>
    <div className="options">
      {actions.map(([name,Glyph,label])=><button key={name} data-edit={name} onClick={()=>editAction(name)}>
        <Glyph/>{label}</button>)}
    </div>
    {confirm&&<DeletePage page={page} cancel={()=>ask(null)} remove={remove}/>}
    {canUndo&&!confirm&&<div className="undoPage" role="status">Страница удалена
      <button onClick={()=>{if(commit(undo.pages,undo.page,undo.homeIndex,undo.joins))setUndo(null);}}>Отменить</button>
    </div>}
  </div>;
}
