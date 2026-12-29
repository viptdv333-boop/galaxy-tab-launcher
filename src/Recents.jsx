import {RecentSuggestion} from './RecentSuggestion';
import {useDeskTransfer,slideDesk} from './useDeskTransfer';
import {holdDelay} from './touchTiming.mjs';
import {RecentSettings,ActivityList,AppDetails,ConfirmStop,confirmedWindows,groupApps,activeTitle} from './ActiveApps';
import {protectedIds,syncKept,keepWindow} from './keptWindows.mjs';
import {savedDesks,MonitorPlus} from './DeskSwitch';
import React,{useState,useEffect,useRef,useLayoutEffect} from 'react';
import {normal} from './settingsIndex';
import {dismissKeys} from './TouchKeyboard';
import {newWindowChoices} from './appPairs.mjs';
import {recentCards,panes} from './recentSplits.mjs';
import {zoneAt,overCancel} from './dropZone.mjs';
import {suppressRelease} from './usePanelSwipe';
import {Search,X,Lock,LockOpen,Columns2,Maximize,PictureInPicture2,Monitor,House,Plus,ArrowLeft,Check,Info,EllipsisVertical,Settings,ChevronDown} from 'lucide-react';


// Only keep window handles within this launcher session.
const membership=new Map();
// Reuse the Recents captures and group identities. No extra screen captures,
// storage, or separate polling to render the desktop switcher.
function DesktopPreview({number,rows,previews,Icon,active,select}){
  const cards=recentCards(rows).slice(0,3);
  return <button className="deskThumb" data-transfer-to={number} aria-label={'Рабочий стол '+number}
    title={'Рабочий стол '+number} aria-current={active}
    onClick={()=>select(number)}>
    <span className="deskMini" aria-hidden="true" data-cards={cards.length}>
      {!cards.length&&<Monitor size={19}/>}
      {cards.map((members,index)=>{
        const layout=members.length>1?panes(members[0].split):null;
        return <span className="miniTask" key={members[0].id} style={{zIndex:3-index}}>
          {members.map((w,i)=>{
            const shot=previews[w.id.split('-')[0]];
            return <span className="miniWindow" key={w.id} style={layout?.[i]}>
              {shot?.image?<img alt="" draggable={false} src={shot.image}/>:<Icon app={{...w,id:w.system||w.id,icon:w.icon||shot?.icon}}/>}
            </span>;
          })}
        </span>;
      })}
    </span>
    <span className="deskNumber">{number}</span>
  </button>;
}
function Card({members,previews,Icon,kept,toggle,closing,remove,focus,transfer,placement,changeLock,notify}){
  const locked=members.filter(w=>kept.has(w.id));
  const allLocked=locked.length===members.length;
  const grouped=members.length>1,title=members.map(w=>w.title).join(' + ');
  const rects=grouped?panes(members[0].split):null;
  const shot=w=>previews[w.id.split('-')[0]];
  const icon=w=>({...w,id:w.system||w.id,icon:w.icon||shot(w)?.icon});
  const grip=useRef();
  function begin(e,member){
    if(!transfer||closing||e.button!==0||e.isPrimary===false)return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grip.current={member,id:e.pointerId,x:e.clientX,y:e.clientY};
  }
  function slide(e){
    const s=grip.current;
    if(!s||s.id!==e.pointerId)return;
    if(!s.lift&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<9)return;
    transfer(s,e);
  }
  function drop(e,cancel=false){
    const s=grip.current;
    if(!s||s.id!==e.pointerId)return;
    grip.current=null;
    if(s.lift)transfer(s,e,cancel?'cancel':'drop');
  }
  const drag=useRef(),skip=useRef(false),card=useRef(),tapped=useRef();
  useEffect(()=>{
    function abort(){
      const s=drag.current;
      if(!s)return;
      clearTimeout(s.timer);drag.current=null;skip.current=true;
      if(s.axis==='place')placement.cancel(s);
      if(card.current){
        const style=card.current.style;
        style.transition=style.transform=style.opacity='';
      }
    }
    // A second contact cancels both the long press and a pending close.
    const interrupt=e=>{if(drag.current&&drag.current.id!==e.pointerId)abort()};
    window.addEventListener('pointerdown',interrupt,true);
    window.addEventListener('blur',abort);
    window.addEventListener('resize',abort);
    return ()=>{
      window.removeEventListener('pointerdown',interrupt,true);
      window.removeEventListener('blur',abort);
      window.removeEventListener('resize',abort);
      abort();
    };
  },[]);
  const down=e=>{
    if(e.button!==0||e.isPrimary===false||closing)return;
    skip.current=false;
    const member=members[Number(e.target.closest('[data-pane]')?.dataset.pane)]||members[0];
    tapped.current=member.id;
    const s=drag.current={member,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp};
    if(grouped){
      s.group={from:membership.get(member.id)||0,ids:members.map(w=>w.id),tokens:members.map(w=>w.windowToken)};
      s.icons=members.map(icon);
    }
    s.timer=setTimeout(()=>{
      if(s!==drag.current||s.axis||!card.current)return;
      s.axis='place';skip.current=true;suppressRelease();
      placement.start(s,icon(s.member));
    },holdDelay());
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move=e=>{
    const s=drag.current;if(!s||s.id!==e.pointerId)return;
    if(s.axis==='place'){placement.move(s,e);return;}
    const dx=e.clientX-s.x,up=s.y-e.clientY;
    if(!s.axis&&Math.hypot(dx,up)>9){
      skip.current=true;
      s.axis=up>Math.abs(dx)*1.25?'up':'other';
    }
    if(s.axis!=='up')return;
    const node=card.current;
    node.style.transition='none';
    if(allLocked){
      node.style.transform='translateY('+(-Math.min(15,Math.max(0,up)*.1))+'px)';
      return;
    }
    node.style.transform='translateY('+(-Math.max(0,up))+'px)';
    node.style.opacity=Math.max(.22,1-up/280);
  };
  const end=(e,cancel=false)=>{
    const s=drag.current;if(!s||s.id!==e.pointerId)return;
    clearTimeout(s.timer);drag.current=null;
    if(s.axis==='place'){
      if(cancel)placement.cancel(s);else placement.drop(s,e,s.member.id);
      return;
    }
    const up=s.y-e.clientY,dx=Math.abs(e.clientX-s.x);
    if(cancel||Math.hypot(dx,up)>9)skip.current=true;
    const node=card.current;
    node.style.transition='';node.style.transform='';node.style.opacity='';
    const fast=up>=36&&up/Math.max(1,e.timeStamp-s.t)>.55;
    if(!cancel&&s.axis==='up'&&up>dx*1.25&&(up>=Math.min(90,Math.max(54,node.offsetHeight*.33))||fast)){
      if(allLocked)notify('Коснитесь замка, чтобы снять защиту');
      else remove();
    }
  };
  return <article ref={card} className={'recentCard'+(grouped?' splitCard':'')+(closing?' closing':'')} aria-busy={closing}>
    <button className="recentPreview" disabled={closing} title={title} aria-label={title}
      onPointerDown={down} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)}
      onLostPointerCapture={e=>end(e,true)} onContextMenu={e=>e.preventDefault()}
      onClick={e=>{if(!skip.current||e.detail===0)focus(e.detail?tapped.current:null);skip.current=false;tapped.current=null;}}>
      {members.map((w,i)=>{
        const image=shot(w)?.image;
        const content=image?<img draggable={false} src={image} alt=""/>:<span>{w.title}</span>;
        return grouped?<span className="recentPane" key={w.id} data-pane={i} style={rects[i]}>{content}</span>:<React.Fragment key={w.id}>{content}</React.Fragment>;
      })}
    </button>
    {members.map((item,i)=><button key={item.id} className="recentMark" data-instance={item.id} disabled={closing} aria-pressed={kept.has(item.id)}
      style={grouped?{'--slot':i-(members.length-1)/2}:undefined}
      aria-label={'Действия · '+item.title} aria-haspopup="menu" title="Действия с окном" onClick={e=>toggle(e,item)}
      onPointerDown={e=>begin(e,item)} onPointerMove={slide} onPointerUp={e=>drop(e)}
      onPointerCancel={e=>drop(e,true)} onLostPointerCapture={e=>drop(e,true)} onContextMenu={e=>e.preventDefault()}>
      <Icon app={icon(item)}/>
      {grouped&&kept.has(item.id)&&<i><Lock size={13}/></i>}
    </button>)}
    {!!locked.length&&<div className="recentLocks">
      {locked.map(w=><button className="unlockRecent" key={w.id} disabled={closing}
        aria-label={'Снять защиту · '+w.title} title={'Снять защиту · '+w.title} onClick={()=>changeLock(w,false)}>
        <Lock strokeWidth={2.3}/>{grouped&&<small>{members.indexOf(w)+1}</small>}
      </button>)}
    </div>}
    <button className="recentClose" disabled={closing||allLocked}
      aria-label={(grouped?'Закрыть группу · ':'Закрыть · ')+title}
      onClick={remove}><X size={18} strokeWidth={2.3}/></button>
  </article>;
}
// Windows sometimes supplies the executable name (e.g. "olk") instead of the
// launcher label. Match both names without duplicating the running application.
function useWindowIndex(apps){
  return React.useMemo(()=>{
    const catalog=new Map(apps.map(app=>[app.id,app]));
    const entry=w=>catalog.get(w.appKey)||catalog.get(w.system);
    return {
      matches:(w,q)=>!q||[w.title,w.name,entry(w)?.name].some(v=>v&&normal(v).includes(q)),
      label:w=>entry(w)?.name||w.name||w.title,
      icon:(w,fallback)=>({...w,id:w.system||entry(w)?.id||w.id,name:entry(w)?.name||w.name,
        icon:w.icon||entry(w)?.icon||fallback})
    };
  },[apps]);
}

function WindowSearch({title,term,type,submit}){
  const field=useRef();
  return <label className="windowSearch"><Search size={20}/>
    <input ref={field} type="search" aria-label={title} placeholder="Поиск" spellCheck={false} value={term}
      onChange={e=>type(e.target.value)}
      onKeyDown={e=>{
        if(e.key==='Enter'&&!e.repeat&&!e.nativeEvent.isComposing&&normal(term)){
          e.preventDefault();submit();
        }
      }}/>
    {term&&<button type="button" aria-label="Очистить поиск" onMouseDown={e=>e.preventDefault()}
      onClick={e=>{e.preventDefault();type('');field.current?.focus({preventScroll:true})}}><X size={18}/></button>}
  </label>;
}

function DeskAdd({number,items,apps,Icon,api,back,assign,refresh,close,enter}){
  const [term,type]=useState(''),[busy,setBusy]=useState(''),[error,report]=useState('');
  const pending=useRef(null);
  useEffect(()=>()=>{if(pending.current){pending.current=null;api.workspace('cancel-launch',number).catch(()=>{})}},[number]);
  const needle=normal(term);
  const match=v=>normal(v||'').includes(needle);
  const index=useWindowIndex(apps);
  const windows=items.filter(w=>membership.get(w.id)!==number&&index.matches(w,needle));
  const running=new Set(items.map(w=>w.appKey||w.system).filter(Boolean));
  const catalog=React.useMemo(()=>[...apps].sort((a,b)=>a.name.localeCompare(b.name,'ru')),[apps]);
  const available=catalog.filter(a=>!running.has(a.id)&&match(a.name));
  const additional=newWindowChoices(catalog,items,null,match);
  const start=async (app,extra=false)=>{
    if(pending.current)return;
    dismissKeys();report('');setBusy(app.name);pending.current=app.id;
    const result=await api.workspace(extra?'launch-new':'launch',number,app.id).catch(()=>'failed');
    if(pending.current!==app.id)return;
    pending.current=null;setBusy('');
    if(result==='opened'){close();return}
    if(result==='assigned'){enter(number);refresh(true);return}
    type('');refresh(true);
    report(({
      exists:'Приложение уже открыто. Выберите его окно.',
      gone:'Окно уже закрыто. Выберите приложение в списке.',
      busy:'Дождитесь завершения переключения рабочего стола.',
      inventory:'Не удалось получить список окон.',
      unplaced:'Окно не найдено. Проверьте открытые окна перед повторным запуском.',
      cancelled:'Переход на рабочий стол отменён.'
    })[result]||'Не удалось открыть '+app.name);
  };
  const move=w=>{if(!pending.current){dismissKeys();assign(w.id,number)}};
  const cancel=()=>{dismissKeys();back()};
  return <div className="windowMenuCover deskCover addCover" onClick={e=>{if(e.target===e.currentTarget)cancel()}} onWheel={e=>e.stopPropagation()}>
    <section className="pairOptions deskAdd" style={{height:Math.min(670,260+Math.ceil(items.length/2)*74+Math.ceil(apps.length/7)*94)}} role="dialog" aria-modal="true" aria-label={'Добавить окно на рабочий стол '+number}>
      <header><strong>Рабочий стол {number}</strong><button onClick={cancel} aria-label="Отмена"><X/></button></header>
      {busy?<div className="deskWaiting" role="status">
        <span>Открытие · {busy}</span>
        <button onClick={cancel}>Отменить размещение</button>
      </div>:<>
        <WindowSearch title="Поиск окон и приложений" term={term} type={v=>{type(v);report('')}}
          submit={()=>{if(windows.length)move(windows[0]);else if(available.length)start(available[0]);else if(additional.length)start(additional[0],true)}}/>
        {error&&<div role="alert">{error}</div>}
        <div className="pairScroll" key={needle}>
          {!!windows.length&&<><h3>Переместить открытое окно</h3><div className="deskSources">
            {windows.map(w=><button data-source={w.id} key={w.id} onClick={()=>move(w)}>
              <Icon app={index.icon(w)}/>
              <span>{w.title}<small>{membership.has(w.id)?'Рабочий стол '+membership.get(w.id):'Недавние'}</small></span>
            </button>)}
          </div></>}
          {!!additional.length&&<><h3>Открыть новое окно</h3><div className="deskSources">
            {additional.map(a=><button key={a.id} data-new-window={a.id} onClick={()=>start(a,true)}>
              <Icon app={a}/><span>{a.name}<small>Новое окно</small></span>
            </button>)}
          </div></>}
          {!!available.length&&<><h3>Открыть приложение</h3><div className="pairApps">
            {available.map(a=><button data-launch={a.id} key={a.id} onClick={()=>start(a)}><Icon app={a}/><span>{a.name}</span></button>)}
          </div></>}
          {!available.length&&!additional.length&&!windows.length&&<p>{needle?'Ничего не найдено':'Нет других окон и приложений'}</p>}
        </div>
      </>}
    </section>
  </div>;
}

// History and window inventory are newest first. Stable sorting uses recency
// to break ties, with unvisited running apps as the final fallback.
function recommendations(pool,history,pinned,open=[],minimum=0){
  const count=new Map(),excluded=new Set(pinned);
  for(const id of history){
    if(pool.has(id)&&!excluded.has(id))count.set(id,(count.get(id)||0)+1);
  }
  for(const row of open){
    const id=row.appKey||row.system;
    if(pool.has(id)&&!excluded.has(id)&&!count.has(id))count.set(id,0);
  }
  return [...count.keys()].filter(id=>count.get(id)>=minimum)
    .sort((a,b)=>count.get(b)-count.get(a)).slice(0,4).map(id=>pool.get(id));
}
function PairPicker({side,first,items,apps,previews,Icon,choose,back,history,pinned,opening}){
  const [term,type]=useState(''),[expanded,expand]=useState(false);
  // Back clears the filter before leaving the picker. The explicit cancel
  // control and cancellation of a pending launch still take precedence.
  useEffect(()=>{
    if(!term||opening)return;
    const clear=e=>{e.preventDefault();e.stopImmediatePropagation();dismissKeys();type('')};
    window.addEventListener('recent-back',clear,true);
    return ()=>window.removeEventListener('recent-back',clear,true);
  },[!!term,opening]);
  const q=normal(term);
  const match=w=>!q||[w.title,w.name].some(s=>s&&normal(s).includes(q));
  const live=new Set(items.map(w=>w.appKey||w.system).filter(Boolean));
  if(first.suggested)live.add(first.appKey);
  const index=useWindowIndex(apps);
  const others=items.filter(w=>w.id!==first.id&&(!first.suggested||(w.appKey||w.system)!==first.appKey)&&index.matches(w,q));
  const open=(mode,id)=>{
    dismissKeys();
    if(!first.suggested)return choose(mode,first.id,id);
    if(mode==='split')return choose('app-window',first.appKey,id);
    choose('split-apps',first.appKey,id);
  };
  // Include closed apps in the frequency ranking only. An existing window
  // should be picked directly, never launched again via a suggested tile.
  const pool=new Map(apps.filter(a=>!live.has(a.id)&&match(a)).map(a=>[a.id,a]));
  const source=first.appKey||first.system;
  // Keep each open window selectable. Only the explicit plus action
  // creates a new view, including when some other app occupies pane one.
  const extra=newWindowChoices(apps,items,source,name=>match({name}));
  const newPane=a=>{
    dismissKeys();
    if(first.suggested)return choose('split-start-new',source,a.id);
    return choose('split-new',first.id,a.id);
  };
  const frequent=!q&&history?recommendations(pool,history,pinned,[],2):[];
  for(const a of frequent)pool.delete(a.id);
  const available=[...pool.values()];
  const compact=frequent.length>0&&others.length>3;
  const pickApp=a=>open('split-app',a.id);
  const renderApp=a=><button key={a.id} onClick={()=>pickApp(a)} aria-label={a.name}>
    <Icon app={a}/><span>{a.name}</span></button>;
  const shot=w=>previews[w.id.split('-')[0]]?.image;
  const tile=w=><Icon app={index.icon(w,previews[w.id.split('-')[0]]?.icon)}/>;
  return <section className="pairPicker" data-side={side} aria-label="Разделить экран">
    <div className="pairFirst">
      <div>{tile(first)}<strong>{first.title}</strong></div>
      {shot(first)?<img src={shot(first)} alt="" draggable={false}/>:<div className="pairLarge">{tile(first)}</div>}
    </div>
    <div className="pairOptions">
      <header><strong>Выберите второе приложение</strong>
        <button onClick={()=>{dismissKeys();back()}} aria-label="Отменить разделение"><ArrowLeft className="pairReturn"/><X className="pairCancel"/></button></header>
      <WindowSearch title="Поиск приложения" term={term} type={type}
        submit={()=>{if(others.length)open('split',others[0].id);else if(available.length)pickApp(available[0]);else if(extra.length)newPane(extra[0])}}/>
      <div className="pairScroll" key={q}>
        {!!extra.length&&<div className="deskSources pairBlank">
          {extra.map(a=><button key={a.id} data-new-window={a.id} aria-label={a.name+' · Новое окно'} onClick={()=>newPane(a)}>
            <Icon app={a}/><span>{a.name}<small>Новое окно</small></span><Plus size={20}/>
          </button>)}
        </div>}
        {!!others.length&&<><h3 className="pairSection">Недавние{compact&&<button aria-expanded={expanded}
          onClick={()=>expand(!expanded)}>{expanded?'Свернуть':'Все окна · '+others.length}<ChevronDown size={17}/></button>}</h3>
          <div className="pairWindows" data-compact={compact&&!expanded} data-filtered={!!q}>
          {(compact&&!expanded?others.slice(0,3):others).map(w=><button key={w.id} className="recentPreview" onClick={()=>open('split',w.id)} aria-label={w.title}>
            {q?<>{tile(w)}<strong>{index.label(w)}{w.title!==index.label(w)&&<small>{w.title}</small>}</strong></>:
              <>{shot(w)?<img src={shot(w)} alt="" draggable={false}/>:<div>{tile(w)}</div>}
              <strong>{w.title}</strong></>}</button>)}
        </div></>}
        {!!frequent.length&&<><h3>Часто используемые</h3>
          <div className="pairApps frequentApps" role="group" aria-label="Часто используемые">{frequent.map(renderApp)}</div></>}
        {!!available.length&&<><h3>Приложения</h3><div className="pairApps">{available.map(renderApp)}</div></>}
        {!extra.length&&!others.length&&!available.length&&!frequent.length&&<p>{q?'Ничего не найдено':'Нет других приложений'}</p>}
      </div>
    </div>
  </section>;
}
// Only the preview updates during a drag. Keep the window thumbnails stationary.
const PlacementPreview=React.forwardRef(function PlacementPreview({DropPreview},ref){
  const [drop,show]=useState(null);
  React.useImperativeHandle(ref,()=>show,[]);
  return drop?<DropPreview drop={drop}/>:null;
});
function CloseDesktop({dialog,back,confirm}){
  const [keep,retain]=useState(false);
  const {drop,eligible,locked,pending}=dialog;
  const count=eligible.length;
  return <div className="windowMenuCover deskCover" onClick={e=>{if(!pending&&e.target===e.currentTarget)back()}}>
    <div role="alertdialog" aria-modal="true" aria-labelledby="closeDeskTitle" aria-describedby="closeDeskNote"
      className="windowMenu deskConfirm" onKeyDown={e=>{
        if(e.key!=='Tab')return;
        const buttons=[...e.currentTarget.querySelectorAll('button:enabled')];
        if(!buttons.length)return;
        e.preventDefault();
        const next=buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1);
        buttons[(next+buttons.length)%buttons.length].focus();
      }}>
      <strong id="closeDeskTitle">Закрыть рабочий стол {drop}?</strong>
      <div id="closeDeskNote">
        {!!count&&!keep&&<p>{count===1?'Вместе со столом закроется окно «'+eligible[0].title+'».':'Вместе со столом закроются все окна без защиты ('+count+').'}</p>}
        {!!count&&keep&&<p>Окна останутся в «Недавних».</p>}
        {!!locked&&!keep&&<p>Защищённые окна останутся в «Недавних».</p>}
        {!count&&!locked&&<p>На этом рабочем столе нет открытых окон.</p>}
      </div>
      {!!count&&<button role="checkbox" disabled={pending} aria-checked={keep} onClick={()=>retain(!keep)}>
        <i>{keep&&<Check size={16} strokeWidth={3}/>}</i>Оставить окна открытыми
      </button>}
      <footer>
        <button autoFocus disabled={pending} onClick={back}>Отмена</button>
        <button data-confirm-desk disabled={pending} onClick={()=>confirm(keep)}>Закрыть</button>
      </footer>
    </div>
  </div>;
}
function DeskPicker({from,desks,assign,create,cancel,busy=false}){
  return <div className="windowMenuCover deskCover" onClick={e=>{if(e.target===e.currentTarget&&!busy)cancel()}}>
    <div role="dialog" aria-modal="true" aria-label="Переместить окно" className="windowMenu deskPicker" aria-busy={busy}>
      <strong>Переместить окно</strong>
      {desks.filter(id=>id!==from).map(id=>
        <button key={id} disabled={busy} data-move-to={id} onClick={()=>assign(id)}><Monitor/>Рабочий стол {id}</button>)}
      {desks.length<4&&<button disabled={busy} data-move-to="new" onClick={create}><MonitorPlus/>Новый рабочий стол</button>}
      {!!from&&<button disabled={busy} data-move-to="0" onClick={()=>assign(0)}><House/>Вернуть в «Недавние»</button>}
      <button disabled={busy} data-move-cancel onClick={cancel}><ArrowLeft/>Отмена</button>
    </div>
  </div>;
}

export function CaptionDestination({api,request,close,notify}){
  const {from,ticket}=request;
  const lock=useRef(false),live=useRef(true);
  const [busy,setBusy]=useState(false);
  const [desks]=useState(()=>[...new Set([...savedDesks(),from])].sort());
  useEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
  async function go(to,adding=false){
    if(lock.current||!Number.isInteger(to))return;
    lock.current=true;setBusy(true);
    let done=false;
    try{
      done=await api.workspace('relocate',to,ticket);
      if(done&&adding)localStorage.setItem('tablet.desks',JSON.stringify([...desks,to].sort()));
    }catch{done=false}
    if(!live.current)return;
    close();
    if(!done)notify('Не удалось вернуть окно. Проверьте «Недавние».');
  }
  const cancel=()=>go(from);
  useEffect(()=>{
    const back=e=>{e.preventDefault();cancel()};
    window.addEventListener('recent-back',back);
    return ()=>window.removeEventListener('recent-back',back);
  });
  return <DeskPicker {...{from,desks,busy,cancel}} assign={go} create={()=>go([1,2,3,4].find(n=>!desks.includes(n)),true)}/>;
}
export default function Recents({DropPreview,close,splitBinding,cancelSplitApp=close,notify,Icon,api,workspace=0,apps=[],splitApp='',splitFrom='',splitSide=null,visited=[],pinned=[],clearHistory,launch}){
  const track=useRef(),initial=useRef(workspace),edgeStart=useRef(splitApp);
  const [menu,setMenu]=useState(null),[split,pair]=useState(splitFrom||null);
  const [side,orient]=useState(splitSide),placing=useRef(),preview=useRef();
  const placement={
    start(s,item){
      const bounds=track.current.parentElement.getBoundingClientRect();
      placing.current={s,item,bounds};
      preview.current?.({x:s.x,y:s.y,item,zone:'cancel',windowDrag:!!s.member});
    },
    cancel(s){
      if(s&&s!==placing.current?.s)return;
      placing.current?.control?.classList.remove('dropTarget');
      placing.current=null;preview.current?.(null);
    },
    move(s,e){
      const d=placing.current;
      if(d?.s!==s)return;
      const {width,height}=d.bounds,x=e.clientX,y=e.clientY;
      const cancel=Math.hypot(x-s.x,y-s.y)<18||overCancel(x,y,width,height);
      // Reuse the visible desktop selectors. Outside these controls the
      // four edges still split, and the centre opens a floating window.
      const control=s.member&&!cancel?document.elementFromPoint(x,y)?.closest('[data-transfer-to]'):null;
      const dest=control?.dataset.transferTo;
      const same=dest===String(membership.get(s.member?.id)||0);
      const zone=cancel||same?'cancel':dest?'workspace':zoneAt(x,y,width,height);
      const next=zone==='workspace'?control:null;
      if(next!==d.control){
        d.control?.classList.remove('dropTarget');
        d.control=next;next?.classList.add('dropTarget');
      }
      const destination=dest==='new'?'Новый рабочий стол':dest==='0'?'Вернуть в «Недавние»':'Перенести на рабочий стол '+dest;
      const label=next?(s.group?'Вся группа · '+destination:destination):null;
      preview.current?.({x,y,item:d.item,zone,label,group:next?s.icons:null,windowDrag:!!s.member});
      return zone;
    },
    drop(s,e,id,suggest){
      const zone=placement.move(s,e);
      const desk=placing.current?.control?.dataset.transferTo;
      placement.cancel(s);
      if(!zone||zone==='cancel')return;
      if(zone==='workspace'){
        if(!id||!desk)return;
        if(desk==='new')create(id,s.group);
        else assign(id,Number(desk),false,s.group);
        return;
      }
      if(suggest)return suggest(zone);
      if(zone==='popup')selectMode('popup',id);
      else startPair(id,zone);
    }
  };
  useEffect(()=>{
    // Preserve the native inertial scroll until a sustained press lifts a card.
    const guard=e=>{
      if(!placing.current)return;
      if(e.touches.length!==1){placement.cancel();return;}
      if(e.cancelable)e.preventDefault();
    };
    const node=track.current;
    node?.addEventListener('touchmove',guard,{passive:false});
    node?.addEventListener('touchstart',guard,{passive:true});
    return ()=>{
      node?.removeEventListener('touchmove',guard);
      node?.removeEventListener('touchstart',guard);
    };
  },[!!split]);
  const [desks,save]=useState(savedDesks),[active,visit]=useState(0),[dialog,prompt]=useState(null);
  const [activity,browse]=useState(null),[request,confirmStop]=useState(null);
  const [more,options]=useState(''),[recommend,enable]=useState(()=>localStorage.getItem('tablet.recent.suggest')==='1');
  const change=value=>{
    try{
      localStorage.setItem('tablet.recent.suggest',value?'1':'0');
      if(!value)clearHistory?.();
      enable(value);
    }catch{notify('Не удалось сохранить настройку')}
  };
  const backActivity=()=>browse(activity?.fromList?{list:true}:null);
  const deskIds=useRef(desks);
  deskIds.current=desks;
  const target=useRef(),reveal=useRef(),[revision,update]=useState(0);
  // The picker replaces the strip. Keep only coordinates and a window key,
  // not the whole preview tree, while choosing a second app.
  const stripPosition=useRef(null);
  const startPair=(source,edge)=>{
    const row=track.current;
    if(row){
      const grids=Array.from(row.querySelectorAll('.deskGrid'),g=>[g.parentElement.dataset.desk,g.scrollLeft]);
      const mark=Array.from(row.querySelectorAll('[data-instance]')).find(n=>n.dataset.instance===source);
      stripPosition.current={active,grids,left:row.scrollLeft,width:row.clientWidth,
        key:mark?.dataset.instance,x:mark?.getBoundingClientRect().left};
    }
    target.current=null;reveal.current=null;
    setMenu(null);orient(edge);pair(source);
  };
  useLayoutEffect(()=>{
    const saved=stripPosition.current,row=track.current;
    if(split||!row||!saved)return;
    stripPosition.current=null;
    const panel=row.querySelector('[data-desk="'+saved.active+'"]');
    const scale=row.clientWidth/Math.max(1,saved.width);
    const freeEnd=Math.max(0,row.firstElementChild.offsetWidth-row.clientWidth*.84);
    row.scrollLeft=saved.active&&panel?panel.offsetLeft-row.clientWidth*.08:Math.min(freeEnd,saved.left*scale);
    for(const [id,left] of saved.grids){
      const grid=row.querySelector('[data-desk="'+id+'"] .deskGrid');
      if(grid)grid.scrollLeft=left*scale;
    }
    // Preserve the source even if another window closed or the device rotated.
    const mark=panel&&Array.from(panel.querySelectorAll('[data-instance]')).find(n=>n.dataset.instance===saved.key);
    if(mark){
      const offset=mark.getBoundingClientRect().left-saved.x*scale;
      if(Math.abs(offset)>1){
        if(saved.active)mark.closest('.deskGrid').scrollLeft+=offset;
        else row.scrollLeft=Math.min(freeEnd,row.scrollLeft+offset);
      }
    }
    if(!panel)visit(0);
  },[split]);
  const enter=(id,win)=>{
    reveal.current=win;
    setMenu(null);prompt(null);pair(null);
    target.current=id;update(n=>n+1);visit(id);
  };
  useLayoutEffect(()=>{
    if(target.current==null||!track.current)return;
    const id=target.current;target.current=null;
    const node=track.current.querySelector('[data-desk="'+id+'"]');
    const row=track.current;
    let left=id&&node?node.offsetLeft-row.clientWidth*.08:0;
    // The window may be in a later column of a long strip. Scroll the
    // inner grid separately so Chromium doesn't snap to a different desk.
    const win=reveal.current;reveal.current=null;
    if(win&&node){
      const card=Array.from(node.querySelectorAll('[data-instance]')).find(el=>el.dataset.instance===win)?.closest('.recentCard');
      if(card){
        const box=card.getBoundingClientRect();
        if(id){
          const grid=card.parentElement,view=grid.getBoundingClientRect();
          const pad=row.clientWidth*.01;
          if(box.left<view.left+pad-1||box.right>view.right-pad+1){
            slideDesk(grid,grid.scrollLeft+box.left-view.left-pad);
          }
        }else{
          left=Math.max(0,Math.min(node.offsetWidth-row.clientWidth*.84,
            box.left-node.getBoundingClientRect().left+box.width/2-row.clientWidth*.42));
        }
      }
    }
    slideDesk(row,left);
  },[revision]);
  // Windows touch scrolls natively. Commit a deliberate slow drag, even
  // when the finger pauses at release and Chromium sees no fling velocity.
  useEffect(()=>{
    const row=track.current;
    if(!row||!desks.length)return;
    let start,frame;
    const cancel=()=>{start=null;cancelAnimationFrame(frame)};
    const begin=e=>{
      cancel();
      if(e.touches.length!==1)return;
      const {clientX:x,clientY:y}=e.touches[0];
      start={left:row.scrollLeft,width:row.clientWidth,x,y};
    };
    const finish=e=>{
      const p=start;cancel();
      if(!p||e.touches.length||p.width!==row.clientWidth||placing.current)return;
      const finger=e.changedTouches[0],dx=p.x-finger.clientX;
      if(Math.abs(dx)<p.width*.26||Math.abs(dx)<Math.abs(p.y-finger.clientY)*1.3)return;
      const first=row.firstElementChild;
      if(!first)return;
      const lastFree=Math.max(0,first.offsetWidth-p.width*.84);
      const stops=[lastFree,...Array.from(row.querySelectorAll('.deskPanel'),n=>n.offsetLeft-p.width*.08)];
      const from=stops.findIndex(s=>Math.abs(s-p.left)<=3);
      const to=stops[from+Math.sign(dx)];
      if(from<0||to==null)return;
      frame=requestAnimationFrame(()=>{
        // Inner workspace rows, emblem drags and long holds do not move the outer track.
        if(!row.isConnected||p.width!==row.clientWidth||(row.scrollLeft-p.left)*Math.sign(dx)<p.width*.18)return;
        slideDesk(row,to);
      });
    };
    row.addEventListener('touchstart',begin,{passive:true});
    row.addEventListener('touchend',finish,{passive:true});
    row.addEventListener('touchcancel',cancel);
    return ()=>{
      cancel();row.removeEventListener('touchstart',begin);row.removeEventListener('touchend',finish);
      row.removeEventListener('touchcancel',cancel);
    };
  },[desks,!!split]);
  // A narrow strip of the adjacent page remains visible. Its close
  // controls must not receive a tap intended to bring that page into view.
  const peek=id=>active===id?{}:{
    'data-peek':true,
    onClick:e=>{
      if(e.target!==e.currentTarget)return;
      e.stopPropagation();
      if(id)enter(id);
      else slideDesk(track.current,Math.max(0,e.currentTarget.offsetWidth-track.current.clientWidth*.84));
    }
  };
  // Blank space on the ungrouped page returns home. A touch on an adjacent
  // page still pages the strip, and a drag or a scroll must never leave DeX.
  const blank=useRef(null),leaving=useRef(false);
  const leaveDesk=async()=>{
    if(leaving.current)return;
    leaving.current=true;
    try{
      if(!workspace&&!active||await changeDesk('switch',0)){
        if(live.current)close();
      }
    }finally{leaving.current=false}
  };
  const isSpace=node=>!active&&node.matches('.taskTrack,.recentList:not([data-peek]),.recentList:not([data-peek])>.recentEmpty');
  const beginSpace=e=>{
    blank.current=e.isPrimary&&e.button===0&&isSpace(e.target)?
      {x:e.clientX,y:e.clientY,id:e.pointerId,left:e.currentTarget.scrollLeft,target:e.target}:null;
  };
  const checkSpace=e=>{
    const p=blank.current;
    if(p&&(e.pointerId!==p.id||Math.hypot(p.x-e.clientX,p.y-e.clientY)>9))blank.current=null;
  };
  const tapSpace=e=>{
    const p=blank.current;
    blank.current=null;
    if(!p||e.target!==p.target||!isSpace(e.target)||Math.abs(e.currentTarget.scrollLeft-p.left)>2)return;
    leaveDesk();
  };
  const scroll=e=>{
    blank.current=null;
    const row=e.currentTarget;
    const nearest=Array.from(row.querySelectorAll('.deskPanel')).find(p=>
      Math.abs(p.offsetLeft-row.scrollLeft-row.clientWidth*.08)<row.clientWidth*.44);
    visit(Number(nearest?.dataset.desk)||0);
  };
  const saveDesks=ids=>{save(ids);localStorage.setItem('tablet.desks',JSON.stringify(ids))};
  async function changeDesk(action,n,id){
    if(!api.workspace)return true;
    try{if(await api.workspace(action,n,id))return true;}catch{}
    notify('Не удалось изменить рабочий стол');refresh();return false;
  }
  async function assign(win,id,adding=false,group=null){
    if(!await changeDesk(group?'assign-split':'assign',id,group||win))return;
    for(const member of group?.ids||[win]){
      if(id)membership.set(member,id);else membership.delete(member);
    }
    if(adding)saveDesks([...desks,id].sort());
    enter(id,win);
  }
  async function openDesk(id){
    if(await changeDesk('enter',id))close();
  }
  const create=(win=null,group=null)=>{
    const id=[1,2,3,4].find(n=>!desks.includes(n));
    if(!id)return;
    if(win)return assign(win,id,true,group);
    saveDesks([...desks,id].sort());enter(id);
  };
  const {carried,ghost,strip,transfer,cancelTransfer}=useDeskTransfer(track,assign,create);
  const dropping=useRef(false);
  const askDrop=(id,group)=>{
    // Snapshot only the unprotected instances shown at the time of the question.
    const eligible=group.filter(w=>!protectedIds.has(w.id)&&!pending.current.has(w.id));
    prompt({drop:id,eligible,locked:group.some(w=>protectedIds.has(w.id)),pending:false});
  };
  const disband=async keep=>{
    if(dropping.current)return;
    dropping.current=true;
    const {drop:id,eligible}=dialog;
    const targets=keep?[]:eligible.filter(w=>membership.get(w.id)===id&&
      items.some(row=>row.id===w.id&&row.windowToken===w.windowToken));
    prompt({...dialog,pending:true});
    try{
      if(!await changeDesk('drop',id)){prompt(null);return;}
      for(const [key,desk] of membership)if(desk===id)membership.delete(key);
      saveDesks(desks.filter(n=>n!==id));enter(0);
      if(targets.length)remove(targets.map(w=>w.id),0);
    }finally{dropping.current=false}
  };
  useEffect(()=>{
    const back=e=>{
      if(more)options('');
      else if(request)confirmStop(null);
      else if(activity)backActivity();
      else if(placing.current)placement.cancel();
      else if(carried)cancelTransfer();
      else if(dialog){if(!dropping.current)prompt(null);}
      else if(menu)setMenu(null);
      else if(opening==='popup')cancelPair();
      else if(split){if(!opening)leavePicker();else if(opening==='app')cancelPair();}
      else if(active)enter(0);
      else return;
      e.preventDefault();
    };
    window.addEventListener('recent-back',back);
    return ()=>window.removeEventListener('recent-back',back);
  });
  const pairing=useRef(null),returning=useRef(false);
  async function leavePicker(){
    if(splitApp){cancelSplitApp();return;}
    if(!splitFrom||splitFrom!==split){pair(null);return;}
    if(returning.current)return;
    returning.current=true;
    const caller=splitBinding?.back;
    if(splitBinding&&(!caller||!items?.some(w=>w.id===caller.id&&w.windowToken===caller.token))){close();return;}
    const ok=await api.focusWindow(caller?.id||splitFrom).catch(()=>false);
    if(!live.current)return;
    returning.current=false;
    close();
    if(!ok)notify('Исходное окно уже недоступно');
  }
  const [opening,setOpening]=useState(false);
  const cancelPair=()=>{
    pairing.current=null;setOpening(false);
    api.windowMode('cancel-pair',[]).catch(()=>{});leavePicker();
  };
  useEffect(()=>()=>{
    if(pairing.current)api.windowMode('cancel-pair',[]).catch(()=>{});
  },[]);
  const selectMode=async (mode,...ids)=>{
    if(['split-app','split-new','split-start-new','split-apps','app-window','popup-app'].includes(mode)){
      if(opening||pairing.current)return;
      const ticket=pairing.current={};
      const popup=mode==='popup-app';
      setOpening(popup?'popup':'app');
      // split-app positions the existing window first. Mirror the side when
      // it is the second pane selected after lifting an installed app.
      const reverse=mode==='app-window';
      const edge=reverse?({left:'right',right:'left',top:'bottom',bottom:'top'})[side]:side;
      const binding=splitBinding?.token||(mode==='split-new'?items?.find(w=>w.id===ids[0])?.windowToken:null);
      const ok=await api.windowMode(reverse?'split-app':mode,reverse?[ids[1],ids[0]]:ids,popup?null:edge,...(binding?[binding]:[])).catch(()=>false);
      if(!live.current||pairing.current!==ticket)return;
      pairing.current=null;setOpening(false);
      if(ok)close();else{notify(popup?'Приложение не открылось во всплывающем окне':'Приложение не открылось в режиме разделения');refresh(true);}
      return;
    }
    setMenu(null);
    if(mode==='split'){
      if(opening)return;
      setOpening('windows');
    }else pair(null);
    const applied=await api.windowMode(mode,ids,mode==='split'?side:null,...(splitBinding?[splitBinding.token]:[])).catch(()=>false);
    if(!live.current)return;
    setOpening(false);
    if(applied)close();
    else{notify(mode==='group'?'Не удалось открыть рабочий стол':'Не удалось изменить размер окна');refresh();}
  };
  const [items,set]=useState(null),[previews,show]=useState({});
  const [kept,protect]=useState(()=>new Set(protectedIds)),[busy,mark]=useState(new Set());
  const pending=useRef(new Set()),seq=useRef(0),live=useRef(false),timer=useRef();
  const changeLock=(w,value)=>{
    if(pending.current.has(w.id))return;
    const saved=keepWindow(w,value);
    protect(new Set(protectedIds));
    notify(value?(saved?'Окно останется открытым':'Окно защищено до перезапуска оболочки'):'Защита снята');
  };
  const captureDelay=useRef(),captureEpoch=useRef(0),lastInventory=useRef([]),version=useRef(0);
  const contacts=useRef(new Set()),reading=useRef(0);
  const blocked=useRef(),exitAfterClose=useRef(null);
  // A successful WM_CLOSE only acknowledges delivery. Wait for Windows to
  // remove the last window. A save prompt, another gesture or a new window
  // ends that intent, so delayed replies cannot navigate on the user's behalf.
  useEffect(()=>{
    const intent=exitAfterClose.current;
    if(!intent||!items)return;
    if(active||activity||dialog||split||more||workspace||Date.now()>intent.until||
       items.some(w=>!intent.targets.has(w.id)||intent.targets.get(w.id)!==(w.windowToken||null))){
      exitAfterClose.current=null;
      return;
    }
    if(!items.length&&intent.accepted&&!busy.size){
      exitAfterClose.current=null;
      close();
    }
  },[items,busy,active,activity,dialog,split,more,workspace,close]);
  blocked.current=()=>contacts.current.size||placing.current||pending.current.size||opening||pairing.current||dropping.current;
  function updateShots(list,images){
    const old=new Map(lastInventory.current.map(w=>[w.id,w]));
    lastInventory.current=list;
    const same=w=>old.has(w.id)&&old.get(w.id).windowToken===w.windowToken;
    const added=list.some(w=>!same(w));
    if(added||old.size!==list.length){
      const valid=new Set(list.filter(same).map(w=>w.id.split('-')[0]));
      show(prev=>Object.fromEntries(Object.entries(prev).filter(([id])=>valid.has(id))));
    }
    if(!list.length){clearTimeout(captureDelay.current);captureEpoch.current++;return}
    if(!images&&!added)return;
    clearTimeout(captureDelay.current);
    const epoch=++captureEpoch.current;
    captureDelay.current=setTimeout(async()=>{
      if(!live.current||epoch!==captureEpoch.current)return;
      const shots=await api.previews().catch(()=>null);
      if(!shots||!live.current||epoch!==captureEpoch.current)return;
      const valid=new Set(lastInventory.current.map(w=>w.id.split('-')[0]));
      show(Object.fromEntries(Object.entries(shots).filter(([id])=>valid.has(id))));
    },splitFrom?0:175);
  }
  async function refresh(images=false,passive=false){
    if(passive&&(reading.current||blocked.current()))return;
    const request=++seq.current;
    reading.current=request;
    try{
      const snapshot=await api.getWindows(passive?version.current:0);
      if(!snapshot||!live.current||seq.current!==request||passive&&blocked.current())return;
      const list=Array.isArray(snapshot)?snapshot:snapshot.items;
      if(!Array.isArray(list))throw Error('Missing window list');
      version.current=snapshot.version||0;
      const tokens=new Map(list.map(w=>[w.id,w.windowToken]));
      const ids=new Set(tokens.keys());
      const changed=new Set(lastInventory.current.filter(w=>!tokens.has(w.id)||tokens.get(w.id)!==w.windowToken).map(w=>w.id));
      if(splitFrom&&(!ids.has(splitFrom)||changed.has(splitFrom)||splitBinding&&tokens.get(splitFrom)!==splitBinding.token)){close();notify('Исходное окно уже закрыто');return;}
      if(syncKept(list))protect(new Set(protectedIds));
      for(const id of membership.keys())if(!ids.has(id))membership.delete(id);
      for(const w of list)if(Number.isInteger(w.desk)){
        if(w.desk&&deskIds.current.includes(w.desk))membership.set(w.id,w.desk);
        else membership.delete(w.id);
      }
      if(initial.current){
        if(desks.includes(initial.current)){target.current=initial.current;visit(initial.current);update(n=>n+1);}
        initial.current=0;
      }
      setMenu(prev=>prev&&(!ids.has(prev.id)||changed.has(prev.id))?null:prev);
      browse(prev=>prev?.id&&changed.has(prev.id)?{list:true}:prev);
      prompt(prev=>prev?.move&&changed.has(prev.move)?null:prev);
      if(edgeStart.current){
        edgeStart.current='';
        const app=apps.find(a=>a.id===splitApp);
        if(!app){close();notify('Приложение недоступно');return;}
        const existing=list.find(w=>(w.appKey||w.system)===splitApp);
        pair(existing?.id||{...app,suggested:true,appKey:app.id,title:app.name});
      }else pair(prev=>prev&&!prev.suggested&&(!ids.has(prev)||changed.has(prev))?null:prev);
      set(list);updateShots(list,images);
    }catch{if(!passive&&live.current&&seq.current===request){
      if(splitFrom||splitApp)close();
      notify('Не удалось обновить список окон');
    }}finally{if(reading.current===request)reading.current=0}
  }
  useEffect(()=>{
    live.current=true;refresh(true);
    const cancelReturn=()=>{exitAfterClose.current=null};
    const down=e=>{cancelReturn();contacts.current.add(e.pointerId)};
    const up=e=>contacts.current.delete(e.pointerId);
    let away=false;
    const blur=()=>{away=true;cancelReturn();contacts.current.clear()};
    const sync=()=>{
      const returning=away;
      away=false;
      if(returning||!version.current)refresh(returning);
    };
    // Never shift a card under a finger or initiate another full capture on
    // a timer. When hidden, no inventory requests go to the Windows helper.
    const poll=setInterval(()=>{
      if(!away&&document.visibilityState==='visible'&&!blocked.current())refresh(false,true);
    },2200);
    window.addEventListener('pointerdown',down,true);
    window.addEventListener('keydown',cancelReturn,true);
    window.addEventListener('wheel',cancelReturn,true);
    window.addEventListener('pointerup',up,true);
    window.addEventListener('pointercancel',up,true);
    window.addEventListener('blur',blur);
    window.addEventListener('focus',sync);
    return ()=>{
      live.current=false;seq.current++;captureEpoch.current++;
      clearInterval(poll);clearTimeout(timer.current);clearTimeout(captureDelay.current);
      window.removeEventListener('pointerdown',down,true);
      window.removeEventListener('keydown',cancelReturn,true);
      window.removeEventListener('wheel',cancelReturn,true);
      window.removeEventListener('pointerup',up,true);
      window.removeEventListener('pointercancel',up,true);
      window.removeEventListener('blur',blur);window.removeEventListener('focus',sync);
    };
  },[]);
  const remove=async (ids,scope)=>{
    const visible=new Map(items.map(w=>[w.id,w.windowToken||null]));
    const list=ids.filter(id=>visible.has(id)&&!pending.current.has(id)&&!protectedIds.has(id));
    if(!list.length)return;
    for(const id of list)pending.current.add(id);
    const intent=scope===0&&!workspace&&!active&&!dropping.current&&items.every(w=>pending.current.has(w.id))?
      {targets:visible,accepted:false,until:Date.now()+5000}:null;
    exitAfterClose.current=intent;
    mark(new Set(pending.current));
    const [sent]=await Promise.all([api.closeWindows(list,scope,list.map(id=>visible.get(id))).catch(()=>[]),new Promise(done=>setTimeout(done,240))]);
    if(!live.current)return;
    if(intent)intent.accepted=Array.isArray(sent)&&list.every(id=>sent.includes(id));
    await refresh();
    if(!live.current)return;
    for(const id of list)pending.current.delete(id);
    mark(new Set(pending.current));
    if(sent.length<list.length)notify('Не все окна приняли команду закрытия');
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>refresh(),1100);
  };
  const ungrouped=items?.filter(w=>!membership.has(w.id))||[];
  // Capture only the cards in this workspace, including those scrolled out of view.
  // Do not rebuild the list from newly opened windows during the close request.
  const closeGroup=(rows,scope)=>{
    if(!rows.length)return null;
    const ids=rows.filter(w=>!kept.has(w.id)&&!busy.has(w.id)).map(w=>w.id);
    return <button className={scope?'deskCloseAll':'closeAll'} disabled={!ids.length}
      aria-label={scope?'Закрыть все окна на рабочем столе '+scope:'Закрыть все'}
      onClick={()=>remove(ids,scope)}>Закрыть все</button>;
  };
  const chosen=items?.find(w=>w.id===menu?.id);
  const groups=React.useMemo(()=>groupApps(items,apps,previews),[items,apps,previews]);
  const activeGroup=activity?.id&&groups.find(g=>g.rows.some(w=>w.id===activity.id));
  const stop=group=>{
    const rows=group.rows.filter(w=>!protectedIds.has(w.id)&&!pending.current.has(w.id));
    if(rows.length)confirmStop({name:group.app.name,rows});
  };
  const confirm=()=>{
    const rows=confirmedWindows(request.rows,items);
    confirmStop(null);browse({list:true});
    remove(rows.map(w=>w.id));
  };
  const focus=async w=>{
    const desk=membership.get(w.id);
    if(desk){
      const siblings=items.filter(v=>v.id!==w.id&&membership.get(v.id)===desk);
      selectMode('group',w.id,...siblings.map(v=>v.id));return;
    }
    if(await api.focusWindow(w.id).catch(()=>false))close();
    else{notify('Не удалось переключить окно');refresh();}
  };
  const resume=async(members,selected)=>{
    if(members.length===1)return focus(members[0]);
    const ids=members.map(w=>w.id);
    if(selected&&!ids.includes(selected))return;
    const restored=await api.windowMode('resume-split',ids,null,selected).catch(()=>false);
    if(!live.current)return;
    if(restored)close();
    else{notify('Группа окон уже недоступна');refresh();}
  };
  const openSuggested=app=>{
    const win=items.find(w=>(w.appKey||w.system)===app.id);
    if(!win)return launch(app);
    const members=recentCards(items).find(group=>group.includes(win));
    if(members&&!members.some(w=>busy.has(w.id)))resume(members,win.id);
  };
  const card=members=>{
    const ids=members.map(w=>w.id);
    return <Card key={members.map(w=>w.windowToken||w.id).join(':')} {...{members,previews,Icon,placement,transfer,kept,changeLock,notify}} closing={ids.some(id=>busy.has(id))}
      toggle={(e,w)=>{
        const b=e.currentTarget.getBoundingClientRect();
        setMenu({id:w.id,x:b.left+b.width/2,y:b.bottom,grouped:ids.length>1});
      }}
      remove={()=>remove(ids,membership.get(ids[0])||0)}
      focus={selected=>resume(members,selected)}/>;
  };
  const suggested=React.useMemo(()=>{
    if(!recommend||!items)return [];
    return recommendations(new Map(apps.map(a=>[a.id,a])),visited,pinned,items);
  },[recommend,items,apps,pinned,visited]);
  const dropSuggested=(app,zone)=>{
    const win=items.find(w=>(w.appKey||w.system)===app.id);
    if(win&&busy.has(win.id))return;
    if(zone==='popup')return selectMode(win?'popup':'popup-app',win?.id||app.id);
    // Keep an unopened app as a placeholder until a second pane is chosen.
    startPair(win?.id||{...app,suggested:true,appKey:app.id,title:app.name},zone);
  };
  const first=split?.suggested?split:split&&items?.find(w=>w.id===split);
  if((splitFrom||splitApp)&&!items)return <span className="pairWait" role="status">Загрузка окон…</span>;
  if(first)return <>
    <PairPicker {...{side,first,items,apps,previews,Icon,pinned,opening}} history={recommend?visited:null} choose={selectMode} back={leavePicker}/>
    {opening&&<div className="windowMenuCover">{opening==='app'?
      <button className="pairWait" onClick={cancelPair}>Открытие приложения · Отмена</button>:
      <span className="pairWait" role="status">Разделение экрана…</span>}</div>}
  </>;
  return <>
    <PlacementPreview ref={preview} DropPreview={DropPreview}/>
    {opening==='popup'&&<div className="windowMenuCover"><button className="pairWait" onClick={cancelPair}>Открытие приложения · Отмена</button></div>}
    <button className="count activeCount" aria-live="polite" aria-haspopup="dialog" disabled={!items}
      onClick={()=>{browse({list:true});refresh()}}>{items?activeTitle(groups.length):'Активные приложения'}</button>
    <button className="recentMore" aria-label="Другие параметры" aria-haspopup="menu" aria-expanded={!!more}
      onClick={()=>options('menu')}><EllipsisVertical/></button>
    {more==='menu'&&<div className="windowMenuCover" onClick={()=>options('')}>
      <div role="menu" aria-label="Другие параметры" className="windowMenu recentOptions">
        <button role="menuitem" onClick={e=>{e.stopPropagation();options('settings')}}><Settings/>Настройки</button>
      </div>
    </div>}
    {more==='settings'&&<RecentSettings enabled={recommend} change={change} back={()=>options('')}/>}
    {request?<ConfirmStop request={request} confirm={confirm} back={()=>confirmStop(null)}/>:
      activeGroup?<AppDetails group={activeGroup} {...{Icon,api,focus,notify}} pending={busy} remove={stop} back={backActivity}/>:
      activity?<ActivityList {...{groups,Icon,stop,refresh}} pending={busy} details={g=>browse({id:g.rows[0].id,fromList:true})} back={()=>browse(null)}/>:null}
    <section className="taskTrack" data-transferring={!!carried} data-suggest={!!suggested.length} ref={track} onScroll={scroll} aria-label="Недавние окна"
      onPointerDownCapture={beginSpace} onPointerMoveCapture={checkSpace} onPointerUpCapture={checkSpace}
      onPointerCancelCapture={()=>{blank.current=null}} onClick={tapSpace}>
      <div className="recentList" data-desk="0" {...peek(0)}>
        {recentCards(ungrouped).map(card)}
        {items&&!ungrouped.length&&<p className="recentEmpty">{items.length?'Окна на рабочих столах':'Нет открытых окон'}</p>}
      </div>
      {items&&desks.map(id=>{
        const group=items.filter(w=>membership.get(w.id)===id);
        return <section key={id} className="deskPanel" data-desk={id} {...peek(id)} aria-label={'Рабочий стол '+id}>
          <header><button onClick={()=>openDesk(id)}><Monitor size={17}/>Рабочий стол {id}</button>
            <button aria-label="Добавить окно" onClick={()=>prompt({add:id})}><Plus/></button>
            <button aria-label="Убрать рабочий стол" onClick={()=>askDrop(id,group)}><X/></button>
          </header>
          {group.length?<div className="deskGrid" onClick={e=>{if(e.target===e.currentTarget)openDesk(id)}}>{recentCards(group).map(card)}</div>:
            <div className="deskEmpty" onClick={e=>{if(e.target===e.currentTarget)openDesk(id)}}><button onClick={()=>openDesk(id)}>Нет открытых окон</button>
              <button onClick={()=>prompt({add:id})}><span><Plus size={19}/>Добавить окно</span></button></div>}
          {closeGroup(group,id)}
        </section>;
      })}
    </section>
    {!!(active||workspace)&&!carried&&<button className="createDesk leaveDesk" aria-label="Вернуться на главный экран" onClick={leaveDesk}><House/></button>}
    {items&&desks.length<4&&<button className="createDesk" data-transfer-to="new" aria-label="Новый рабочий стол" onClick={()=>create()}><MonitorPlus/></button>}
    {items&&!!desks.length&&<nav className="deskDots" aria-label="Рабочие столы">
      <button data-transfer-to="0" aria-label="Недавние окна" aria-current={!active} onClick={()=>enter(0)}><House size={18}/></button>
      {desks.map(n=><DesktopPreview key={n} number={n} rows={items.filter(w=>membership.get(w.id)===n)}
        previews={previews} Icon={Icon} active={active===n} select={enter}/>)}
    </nav>}
    {carried&&<>
      <div ref={ghost} className="deskGhost" style={{'--dragX':carried.x+'px','--dragY':carried.y+'px'}}>
        <Icon app={{...carried.item,id:carried.item.system||carried.item.id}}/></div>
      <div className="deskDrop" ref={strip}>
        <div data-drop="0" className={membership.has(carried.item.id)?'':'origin'}><House/>Недавние</div>
        {desks.map(n=><div key={n} data-drop={n} className={membership.get(carried.item.id)===n?'origin':''}><Monitor/>Стол {n}</div>)}
        {desks.length<4&&<div data-drop="new"><MonitorPlus/>Новый</div>}
      </div>
    </>}
    {dialog?.add&&<DeskAdd key={dialog.add} number={dialog.add} back={()=>prompt(null)}
      {...{items,apps,Icon,api,assign,refresh,close,enter}}/>}
    {dialog?.drop&&<CloseDesktop dialog={dialog} back={()=>prompt(null)} confirm={disband}/>}
    {dialog?.move&&<DeskPicker from={membership.get(dialog.move)} desks={desks}
      assign={id=>assign(dialog.move,id)} create={()=>create(dialog.move)} cancel={()=>prompt(null)}/>}
    {chosen&&<div className="windowMenuCover" onClick={()=>setMenu(null)}>
      <div className="windowMenu" role="menu" aria-label={chosen.title} style={{
        left:Math.max(6,Math.min(innerWidth-284,menu.x-139)),top:Math.max(6,Math.min(menu.y+3,innerHeight-445))}}>
        <strong>{chosen.name||chosen.title}</strong>
        <button role="menuitem" className="recentInfo" onClick={()=>browse({id:chosen.id})}><Info/>О приложении</button>
        <button role="menuitem" className="recentSplit" disabled={items.length<2&&!apps.length} onClick={()=>startPair(chosen.id,null)}><Columns2/>Разделить экран</button>
        <button role="menuitem" className="recentPopup" onClick={()=>selectMode('popup',chosen.id)}><PictureInPicture2/>Во всплывающем окне</button>
        <button role="menuitem" onClick={()=>selectMode('full',chosen.id)}><Maximize/>На весь экран</button>
        <button role="menuitem" className="moveDesk" onClick={()=>prompt({move:chosen.id})}><Monitor/>На рабочий стол</button>
        <button role="menuitem" className="keepOpen" disabled={busy.has(chosen.id)} onClick={()=>changeLock(chosen,!kept.has(chosen.id))}>{kept.has(chosen.id)?<><LockOpen/>Снять защиту</>:<><Lock/>Оставить открытым</>}</button>
        <button role="menuitem" className="closePane" disabled={busy.has(chosen.id)||kept.has(chosen.id)}
          onClick={()=>remove([chosen.id],membership.get(chosen.id)||0)}><X/>Закрыть окно</button>
      </div>
    </div>}
    {!!suggested.length&&!active&&!carried&&<div className="recentSuggestions" role="group" aria-label="Рекомендуемые приложения">
      {suggested.map(app=><RecentSuggestion key={app.id} {...{app,Icon,placement}} open={openSuggested} drop={dropSuggested}/>)}
    </div>}
    {!active&&!carried&&closeGroup(ungrouped,0)}
  </>;
}
