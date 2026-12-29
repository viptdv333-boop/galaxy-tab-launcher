import {liftDelay,holdDelay} from './touchTiming.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Check,LayoutGrid,Settings,Pencil,Minus,Plus,Search,Columns2,X,MoreVertical} from 'lucide-react';
import {usePanelBadges} from './usePanelBadges';
import {Counts,Badge} from './Organize';
import {pairTile} from './appPairs.mjs';
import EdgeLayout,{newLayout,shortcutFor} from './EdgeLayout';
import {useEdgeLift} from './useEdgeLift';
import {zoneAt} from './dropZone.mjs';
import {EdgeActions,EdgeFolder} from './EdgeFolder';
import {appKeys,groupPins} from './edgeFolders.mjs';
import {PanelChooser,PanelOrder,PanelDots,TaskRail,TaskEditor} from './EdgeTasks.jsx';
import {panels,tasks} from './edgeTasks.mjs';
import {suppressRelease} from './usePanelSwipe';
const newFolder=members=>({id:'edge:'+crypto.randomUUID().replaceAll('-','').slice(0,16),name:'',color:0,members});

const edge=window.androidShell?.edge;
let revision=-1,cached=[];
const swatches=[0xe0e4ed,0x3c4154,0x4a93ff,0x57caba,0xff9067,0xb88bff];
const hex=v=>'#'+v.toString(16).padStart(6,'0');

function Options({p,change,edit,order,marker,openMarker}){
  const [preview,setPreview]=useState({});
  const pending=useRef({});
  const commit=()=>{
    if(Object.keys(pending.current).length)change(pending.current);
    pending.current={};setPreview({});
  };
  p={...p,...preview};
  const toggle=(field,title)=><button role="switch" aria-checked={p[field]} onClick={()=>change({[field]:!p[field]})}>{title}<i/></button>;
  if(!marker)return <div className="edgeControls">
    <section>{toggle('enabled',p.enabled?'Включено':'Выключено')}</section>
    <section><button className="edgeMarkerLink" aria-label="Маркер" onClick={openMarker}>
      <span>Маркер<small>{p.left?'Слева':'Справа'}{p.locked?' · Положение закреплено':''}</small></span>
      <i style={{background:hex(p.color)}}/><ChevronRight size={18}/></button></section>
    <h3>Панель приложений</h3>
    <section>{toggle('recents','Недавние приложения')}{toggle('labels','Подписи значков')}
      {toggle('split','Разделять экран по касанию')}</section>
    <PanelChooser p={p} change={change} edit={edit} orderPanels={order}/>
  </div>;
  return <div className="edgeControls edgeMarkerControls">
    <h3>Сторона экрана</h3>
    {p.enabled&&<div className="edgeSample" style={{height:p.length,width:p.width,opacity:p.opacity/100,
      background:hex(p.color),top:76+(innerHeight-p.length-152)*p.position/100}}/>}
    <section>
      <div className="edgeChoices">{[true,false].map(left=><button key={String(left)} aria-pressed={p.left===left}
        onClick={()=>change({left})}>{left?'Слева':'Справа'}</button>)}</div>
      {toggle('locked','Закрепить положение')}
      {!p.locked&&<p className="edgeDragTip">Удерживайте маркер и перемещайте его вверх, вниз или на другой край экрана.</p>}
    </section>
    <h3>Внешний вид</h3>
    <section>
      {[['position','Положение',0,100],['length','Длина',64,240],['width','Толщина',5,15],['opacity','Прозрачность',0,90]].map(([k,label,min,max])=>
        <label key={k}><span>{label}<small>{k==='opacity'?100-p[k]:p[k]}{['opacity','position'].includes(k)?'%':''}</small></span><input type="range" aria-label={label} min={min} max={max} disabled={k==='position'&&p.locked}
          value={k==='opacity'?100-p[k]:p[k]} onChange={e=>{
            pending.current={[k]:k==='opacity'?100-Number(e.target.value):Number(e.target.value)};
            setPreview(pending.current);
          }} onPointerUp={commit} onPointerCancel={commit} onBlur={commit} onKeyUp={commit} onLostPointerCapture={commit}/></label>)}
      <div className="edgeColors">{swatches.map((c,i)=><button key={c} aria-label={['Серый','Графит','Голубой','Бирюзовый','Оранжевый','Сиреневый'][i]}
        aria-pressed={p.color===c} style={{'--color':hex(c)}} onClick={()=>change({color:c})}>{p.color===c&&<Check size={19} color={i===1?'white':'#141826'}/>}</button>)}</div>
    </section>
  </div>;
}

export default function EdgeApps({Icon,DropPreview,close}){
  const [data,setData]=useState(),[mode,setMode]=useState('apps'),[q,search]=useState(''),[choice,choose]=useState([]);
  const [drag,lift]=useState(null),[error,report]=useState('');
  const [menu,popup]=useState(null),[group,modify]=useState(null);
  const [layout,setLayout]=useState(null),[saving,lock]=useState(false);
  const [page,select]=useState(null);
  const fromOptions=useRef(false),sideSwipe=useRef();
  const gesture=useRef(),skip=useRef(false),scroll=useRef(),pending=useRef(0),root=useRef(false);
  const counts=usePanelBadges(data?.badges);
  const go=m=>{popup(null);modify(null);setMode(m);search('');choose([]);lift(null);report('')};
  useEffect(()=>{
    let live=true;
    edge('read',revision).then(d=>{
      if(!live||!d)return;
      root.current=d.settings;
      if(d.settings)go('settings');
      if(d.apps){cached=d.apps;revision=d.revision??-1;}
      setData({...d,prefs:{...d.prefs,...panels(d.prefs)},apps:cached,map:new Map(cached.map(a=>[a.id,a]))});
    }).catch(()=>{if(live)close()});
    return ()=>{live=false;clearTimeout(gesture.current?.timer)};
  },[]);
  const back=()=>{
    if(saving)return;
    if(menu){popup(menu.choosing?{...menu,choosing:false}:null);return}
    if(group){
      const cancel=document.querySelector('.edgeLayer [data-cancel-design]');
      if(cancel){cancel.click();return}
      report('');
      return modify(group.edit&&group.fromView?{...group,edit:false}:null);
    }
    if(q){search('');return;}
    if(mode==='order'||mode==='marker')go('settings');
    else if(mode==='pair')go(layout.origin);
    else if((mode==='edit'||mode==='editTasks')&&(root.current||fromOptions.current)){
      fromOptions.current=false;go('settings');
    }
    else if(mode==='apps'||root.current)close();
    else go('apps');
  };
  useEffect(()=>{
    const onBack=e=>{e.preventDefault();back()};
    window.addEventListener('shade-back',onBack);
    return ()=>window.removeEventListener('shade-back',onBack);
  });
  const bindApp=useEdgeLift({enabled:mode==='all'&&!!data?.canSplit,canSplit:data?.canSplit,
    splitAxis:data?.splitAxis,left:data?.prefs.left,lift,launch:(app,point)=>launch(app,point)});
  if(!data)return null;
  const {prefs:p,map,canSplit}=data;
  const current=mode==='editTasks'?'tasks':['all','pair','edit'].includes(mode)?'apps':
    p.panels.includes(page)?page:p.panels[0];
  const available=(data.availableTasks||[]).filter(id=>Object.hasOwn(tasks,id));
  const editPage=id=>{
    fromOptions.current=mode==='settings';select(id);
    go(id==='tasks'?'editTasks':'edit');
  };
  const shift=dx=>{
    if(Math.abs(dx)<38||mode!=='apps'||group)return;
    suppressRelease();popup(null);report('');
    if(p.panels.length===1){if(p.left?dx<0:dx>0)close();return}
    select(p.panels.find(key=>key!==current));
  };
  const beginSwipe=e=>{
    if(!e.isPrimary||e.button!==0||mode!=='apps'||group||e.target.closest('.edgeItem,.edgeGear'))return;
    sideSwipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.target.setPointerCapture(e.pointerId);
  };
  const endSwipe=e=>{
    const s=sideSwipe.current;sideSwipe.current=null;
    if(s?.id===e.pointerId&&Math.abs(e.clientX-s.x)>Math.abs(e.clientY-s.y)*1.25)shift(e.clientX-s.x);
  };
  const pinned=appKeys(p);
  const folders=new Map((p.folders||[]).map(f=>[f.id,f]));
  const entry=id=>{
    const folder=folders.get(id);
    return folder?{...folder,name:folder.name||'Папка',children:folder.members.map(entry)}:
      map.get(id)||pairTile(id,map)||{id,missing:true,name:'Недоступно'};
  };
  const editing=mode==='edit'||mode==='pair',selecting=mode==='pair';
  const update=async patch=>{
    const ticket=++pending.current;
    setData(d=>({...d,prefs:{...d.prefs,...patch}}));
    const saved=await edge('save',patch).catch(()=>false);
    if(ticket!==pending.current)return false;
    setData(d=>({...d,prefs:saved||p}));
    if(!saved)report('Не удалось сохранить настройки');
    return !!saved;
  };
  const saveGroup=async patch=>{
    if(!await update(patch))return false;
    modify(null);report('');return true;
  };
  const openFolder=(folder,edit=false)=>{
    popup(null);report('');modify({folder,edit,fromView:!edit});
  };
  const removePin=a=>{
    popup(null);report('');
    update({items:p.items.filter(k=>k!==a.id),folders:(p.folders||[]).filter(f=>f.id!==a.id)});
  };
  const arrange=async mode=>{
    const id=menu.a.id;
    popup(null);report('');
    const ok=await edge('arrange',id,mode).catch(()=>false);
    if(!ok)report(mode==='details'?'Не удалось открыть сведения о приложении':'Не удалось разместить окно');
  };
  const launch=(a,point)=>{
    if(a.members)return openFolder(folders.get(a.id));
    if(a.missing){report('Приложение недоступно');return;}
    if(!point&&p.split&&canSplit&&!a.parts)point={x:p.left?5:innerWidth-5,y:innerHeight/2};
    edge(point?'drop':'launch',a.id,point?.x,point?.y).then(ok=>{if(!ok)report('Не удалось открыть приложение')});
  };
  const add=id=>{
    if(pinned.has(id))return report('Уже на панели');
    if(p.items.length>=22)return report('На панели уже 22 ярлыка');
    update({items:[...p.items,id]});report('');
    requestAnimationFrame(()=>scroll.current?.scrollTo({top:scroll.current.scrollHeight,behavior:'smooth'}));
  };
  const compose=app=>{
    go('pair');
    setLayout(newLayout(app?.id,mode));
    choose(app?.parts?.map(a=>a.id)||[]);
  };
  const commit=async()=>{
    if(saving||choice.length<2)return;
    const key=shortcutFor(choice,layout);
    const previous=layout.original;
    if(!key||choice.some(id=>!map.has(id)))return report('Замените недоступное приложение');
    if(choice.some((id,n)=>choice.indexOf(id)!==n&&!map.get(id)?.multiInstance))
      return report('Приложение не поддерживает несколько окон. Уберите повтор.');
    if(key===previous)return go(layout.origin);
    if(p.items.includes(key))return report('Такая группа уже на панели');
    if(previous&&!p.items.includes(previous))return report('Группы больше нет на панели');
    if(!previous&&p.items.length>=22)return report('На панели уже 22 ярлыка');
    lock(true);
    try{
      const items=previous?p.items.map(id=>id===previous?key:id):[...p.items,key];
      if(await update({items})){
        go(layout.origin);
        if(!previous)requestAnimationFrame(()=>scroll.current?.scrollTo({top:scroll.current.scrollHeight,behavior:'smooth'}));
      }
    }finally{lock(false)}
  };
  const reorder=keys=>{report('');choose(keys)};
  const remove=(id,at=choice.lastIndexOf(id))=>reorder(choice.filter((k,i)=>i!==at));
  const positions=id=>choice.flatMap((k,i)=>k===id?[i+1]:[]).join('·');
  const pick=a=>{
    if(mode==='all')return launch(a);
    if(!selecting)return add(a.id);
    if(choice.includes(a.id))remove(a.id);
    else if(choice.length<3)reorder([...choice,a.id]);
    else report('Сначала уберите одно приложение из группы');
  };
  const activateTile=a=>{
    if(editing&&a.parts)compose(a);
    else if(!editing||a.members)launch(a);
  };
  const start=(e,a)=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('.edgeRemove')||gesture.current||group)return;
    skip.current=false;
    const {clientX:x,clientY:y,pointerId:id}=e;
    e.currentTarget.setPointerCapture(id);
    const s=gesture.current={id,a,x,y,t:performance.now(),delay:liftDelay(editing?180:80),top:scroll.current.scrollTop};
    if(mode==='apps'&&(p.items.includes(a.id)||!a.missing&&!a.parts))s.timer=setTimeout(()=>{
      if(gesture.current!==s||s.action)return;
      skip.current=true;s.held=true;suppressRelease();popup({a,y});
    },holdDelay());
  };
  const move=e=>{
    const s=gesture.current;
    if(!s||s.id!==e.pointerId)return;
    const x=e.clientX,y=e.clientY,dx=x-s.x,dy=y-s.y;
    if(!s.action&&Math.hypot(dx,dy)<10)return;
    skip.current=true;
    if(!s.action)clearTimeout(s.timer);
    if(s.held){popup(null);s.held=false}
    const inward=p.left?dx:-dx;
    if(!s.action){
      if(mode==='apps'&&p.panels.length>1&&performance.now()-s.t<Math.min(300,s.delay)&&Math.abs(dx)>Math.abs(dy)*1.2)s.action='page';
      else if(editing&&performance.now()-s.t>=s.delay)s.action='sort';
      else if(!editing&&mode==='apps'&&canSplit&&!s.a.members&&!s.a.parts&&!s.a.missing&&
        (inward>Math.abs(dy)*.55||performance.now()-s.t>=s.delay))s.action='drop';
      else if(inward<0&&-inward>Math.abs(dy))s.action='close';
      else s.action='scroll';
    }
    // A quick flick over the rail pages it. Dragging well into the workspace
    // or holding the tile first continues to target a split or floating window.
    if(s.action==='page'&&inward>0&&canSplit&&!s.a.members&&!s.a.parts&&!s.a.missing){
      const bounds=scroll.current.closest('.edgeRail').getBoundingClientRect();
      if(p.left?x>bounds.right+96:x<bounds.left-96)s.action='drop';
    }
    if(s.action==='scroll')scroll.current.scrollTop=s.top-dy;
    if(s.action==='sort'){
      const box=scroll.current.getBoundingClientRect();
      if(y<box.top+35||y>box.bottom-35)scroll.current.scrollTop+=y<box.top+35?-12:12;
      const target=document.elementFromPoint(x,y)?.closest('[data-edge-key]');
      const dest=target?.dataset.edgeKey;
      if(dest!==s.dest){
        clearTimeout(s.timer);s.dest=dest;s.merge=false;
        if(mode==='edit'&&dest&&dest!==s.a.id&&!s.a.members&&!s.a.parts&&!s.a.missing&&
          !entry(dest).parts&&!entry(dest).missing){
          s.timer=setTimeout(()=>{
            if(gesture.current!==s)return;
            s.merge=true;lift(prev=>prev&&({...prev,merge:true}));
          },400);
        }
      }
      lift({item:s.a,x,y,dest,merge:s.merge,sort:true});
    }
    if(s.action==='drop'){
      const rail=scroll.current.closest('.edgeRail').getBoundingClientRect();
      // A return to the source icon can still cancel. After crossing the
      // rail the outer edge belongs to window placement on either side.
      if(p.left?x>rail.right:x<rail.left)s.outside=true;
      const side=s.outside&&(p.left?x<=36:x>=innerWidth-36);
      const zone=!side&&(p.left?x<=rail.right:x>=rail.left)?'cancel':zoneAt(x,y,innerWidth,innerHeight);
      lift({item:s.a,x,y,zone,splitAxis:data.splitAxis});s.zone=zone;
    }
  };
  const stop=()=>{clearTimeout(gesture.current?.timer);gesture.current=null;lift(null)};
  const finish=e=>{
    const s=gesture.current;
    if(!s||s.id!==e.pointerId)return;
    stop();
    if(!s.action&&!s.held&&e.pointerType==='touch'&&(!editing||s.a.members||s.a.parts)){
      skip.current=true;suppressRelease();
      if(Math.hypot(e.clientX-s.x,e.clientY-s.y)<10)activateTile(s.a);
      return;
    }
    if(s.action==='page'){shift(e.clientX-s.x);return}
    if(s.action==='close'&&Math.abs(e.clientX-s.x)>44)close();
    if(s.action==='drop'&&s.zone!=='cancel'){
      const x=e.clientX,y=e.clientY;
      const rail=scroll.current.closest('.edgeRail').getBoundingClientRect();
      const side=s.outside&&(p.left?x<=36:x>=innerWidth-36);
      if((side||(p.left?x>rail.right:x<rail.left))&&zoneAt(x,y,innerWidth,innerHeight)!=='cancel')launch(s.a,{x,y});
    }
    if(s.action==='sort'&&s.dest&&s.dest!==s.a.id){
      if(s.merge){
        const f=folders.get(s.dest);
        const folder=f?{...f,members:[...f.members,s.a.id]}:newFolder([s.dest,s.a.id]);
        saveGroup(groupPins(p,folder));
        return;
      }
      const items=p.items.slice(),i=items.indexOf(s.a.id),j=items.indexOf(s.dest);
      if(i>=0&&j>=0){items.splice(i,1);items.splice(j,0,s.a.id);update({items});}
    }
  };
  const tile=(a,recent=false)=><div key={a.id} className="edgeItem" data-edge-key={a.id} data-to={drag?.dest===a.id?(drag.merge?'merge':'sort'):undefined}>
    <button aria-label={a.name} title={a.name} onPointerDown={e=>start(e,a)} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={e=>e.preventDefault()}
      onClick={e=>{if(!skip.current||!e.detail)activateTile(a);skip.current=false}}>
      {editing?<Icon app={a}/>:<Badge app={a}><Icon app={a}/></Badge>}{p.labels&&<small>{a.name}</small>}
    </button>
    {mode==='edit'&&!recent&&<button className="edgeRemove" aria-label={'Убрать '+a.name} onClick={()=>removePin(a)}><Minus size={15} strokeWidth={3}/></button>}
  </div>;
  const recent=p.recents&&!editing?data.recent.filter(k=>!pinned.has(k)&&map.has(k)).slice(0,2):[];
  const wide=mode!=='apps'||!!group;
  const list=data.apps.filter(a=>a.name.toLowerCase().includes(q.toLowerCase().trim()));
  return <Counts.Provider value={counts}>
    <div className="edgeLayer" data-left={p.left} data-wide={wide} data-extract={!!drag?.extract} data-drag={!!drag&&!drag.sort}
      onClick={e=>{if(e.target===e.currentTarget)group?modify(null):close()}}>
      <aside inert={group||selecting||mode==='order'?true:undefined} className="edgeRail" data-face={current} role="dialog" aria-label="Панель Edge"
        onPointerDown={beginSwipe} onPointerUp={endSwipe} onPointerCancel={()=>{sideSwipe.current=null}}>
        {current==='tasks'?<TaskRail p={p} available={available} editing={mode==='editTasks'} change={update}
          open={id=>edge('task',id).then(ok=>{if(!ok)report('Действие недоступно')}).catch(()=>report('Не удалось выполнить действие'))}
          shift={shift} edit={()=>editPage('tasks')}/>:<>
        <div className="edgeStack" ref={scroll}>
          {recent.length>0&&<div className="edgeRecent">{recent.map(k=>tile(entry(k),true))}</div>}
          <div className="edgePins">{p.items.map(k=>tile(entry(k)))}</div>
          {!p.items.length&&<button aria-label="Добавить приложения" onClick={()=>go('edit')}><Plus/></button>}
        </div>
        <footer>
          <button aria-label="Все приложения" onClick={()=>go('all')}><LayoutGrid/></button>
          <button aria-label="Изменить панель" onClick={()=>editPage('apps')}><Pencil size={20}/></button>
        </footer>
        </>}
        {!wide&&<PanelDots panels={p.panels} current={current} select={select}/>}
        {!wide&&<button className="edgeGear" aria-label="Настройки панели Edge" onClick={()=>go('settings')}><Settings size={22}/></button>}
      </aside>
      {menu&&<EdgeActions {...{menu,p,Icon,arrange}} third={!!data.splitAxis} choose={choosing=>popup({...menu,choosing})} editPair={()=>compose(menu.a)} dismiss={()=>popup(null)} remove={()=>removePin(menu.a)}
        edit={()=>openFolder(folders.get(menu.a.id),true)} create={()=>openFolder(newFolder([menu.a.id]),true)}/>}
      {mode==='order'?<PanelOrder {...{p,available,entry,Icon,back}} change={update}/>:mode==='editTasks'?<TaskEditor {...{p,available,back,close}} change={update}/>:group?<EdgeFolder key={group.folder.id+group.edit} state={group} {...{modify,p,entry,Icon,back,launch,canSplit,lift,report}}
        splitAxis={data.splitAxis} apps={data.apps} keys={()=>edge('keys')} change={saveGroup}/>:wide&&<section className="edgeSheet" role="dialog" data-composing={selecting||undefined} inert={saving||undefined}>
        <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
          <strong>{{settings:'Панель Edge',marker:'Маркер',edit:'Приложения',pair:layout?.original?'Изменить группу':'Выберите 2 или 3 приложения',all:'Все приложения'}[mode]}</strong>
          {mode==='marker'?null:mode==='settings'?<button aria-label={current==='tasks'?'Изменить задачи':'Изменить приложения'} onClick={()=>editPage(current)}><Pencil size={21}/></button>:
            <button aria-label="Параметры панели" onClick={()=>go('settings')}><MoreVertical/></button>}
          <button aria-label="Закрыть" onClick={close}><X size={22}/></button></header>
        {['settings','marker'].includes(mode)?<Options key={mode} marker={mode==='marker'} openMarker={()=>go('marker')} p={p} change={update} edit={editPage} order={()=>go('order')}/>:<>
          {selecting&&<EdgeLayout keys={choice} choose={reorder} {...{layout,setLayout,entry,Icon,remove}}/>}
          <label className="edgeSearch"><Search size={18}/><input type="search" onPointerDown={()=>edge("keys")} placeholder="Поиск" value={q} onChange={e=>search(e.target.value)}/></label>
          <div className="edgeList">
            {list.map(a=><button key={a.id} {...bindApp(a)} aria-pressed={choice.includes(a.id)}
              disabled={mode==='edit'&&pinned.has(a.id)||selecting&&choice.length===3&&!choice.includes(a.id)} onClick={()=>pick(a)}>
              <Icon app={a}/><span>{a.name}</span>{choice.includes(a.id)&&<b>{selecting?positions(a.id):choice.indexOf(a.id)+1}</b>}</button>)}
            {!list.length&&<p>Ничего не найдено</p>}
          </div>
          {editing&&<footer>
            {selecting?<><span>{choice.length} из 3</span><button disabled={choice.length<2||saving} onClick={commit}>
              <Check size={18}/>{layout.original?'Сохранить':'Создать'}</button></>:<>
              <button disabled={p.items.length>=22} onClick={()=>compose()}><Columns2 size={19}/>Создать группу</button>
              <button onClick={()=>go('apps')}>Готово</button></>}
          </footer>}
        </>}
      </section>}
      {drag&&(drag.sort?<div className="dropGhost" style={{left:drag.x,top:drag.y,pointerEvents:'none'}}><Icon app={drag.item}/></div>:<DropPreview drop={drag}/>)}
      {error&&<div className="edgeError" role="status">{error}</div>}
    </div>
  </Counts.Provider>;
}
