import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {canRunAs} from './fileActions.mjs';
import {Shield,Undo2,History,Package,Info,PanelsTopLeft,Columns3,Star,StarOff,ArrowLeft,Folder,FileText,Image,FileArchive,File,Music,Film,HardDrive,Download,Monitor,Home,Usb,ChevronRight,Check,MoreVertical,Search,LayoutGrid,List,Copy,FolderInput,Share2,Trash2,Pencil,FolderPlus,RefreshCw,X,ArrowDownUp,AppWindow} from 'lucide-react';
import {applyText} from './typography.mjs';
import {holdDelay,touchContext,feedbackDelay} from './touchTiming.mjs';
import {dismissKeys} from './TouchKeyboard';
import {useTheme} from './useTheme';
import {canStop,stepText,TransferMeter} from './FileActivity';
import {useFileDrag} from './useFileDrag';
import './my-files.css';
const api=window.androidShell;
const glyphs={recycle:Trash2,recent:History,installer:Package,favorites:Star,folder:Folder,photo:Image,video:Film,music:Music,archive:FileArchive,document:FileText,file:File,
  drive:HardDrive,usb:Usb,pictures:Image,downloads:Download,documents:FileText,desktop:Monitor,home:Home,videos:Film};
const errors={bin:'Корзина Windows недоступна',parent:'Сначала восстановите исходную папку',windows:'Не удалось открыть окно. Можно открыть до пяти окон.',shortcuts:'Не удалось обновить ярлыки главного экрана',locked:'Расположение главного экрана закреплено',favorites:'Не удалось обновить избранное',focus:'Вернитесь в окно «Мои файлы»',missing:'Файл или папка больше недоступны',busy:'Дождитесь завершения операции',
  invalid:'Проверьте имя. Служебные символы и точка в конце недопустимы.',nested:'Нельзя поместить папку в саму себя',
  exists:'В этой папке уже есть объект с таким именем',denied:'Нет доступа к папке или файлу',space:'Недостаточно свободного места',
  cancelled:'Операция остановлена',format:'Откройте этот тип файла через Проводник',limit:'Выберите не более 48 файлов'};
const format=n=>{let i=0;while(n>=1024&&i<4){n/=1024;i++}return n.toLocaleString(formatLocale(),{maximumFractionDigits:1})+' '+['Б','КБ','МБ','ГБ','ТБ'][i]};
// Queue thumbnails only for items actually visible in the scroll area.
const waiting=new Set(),requests=new WeakMap();
let pendingThumbs=0;
function pump(){
  while(pendingThumbs<3&&waiting.size){
    const el=waiting.values().next().value;
    waiting.delete(el);
    const request=requests.get(el);
    if(!request)continue;
    requests.delete(el);visibleThumbs.unobserve(el);
    pendingThumbs++;
    request().finally(()=>{pendingThumbs--;pump()});
  }
}
let visibleThumbs;
function Preview({item}){
  const ref=useRef(),[src,set]=useState(null);
  useEffect(()=>{
    const el=ref.current;
    let active=true;
    visibleThumbs??=new IntersectionObserver(changes=>{
      for(const entry of changes)if(entry.isIntersecting)waiting.add(entry.target);else waiting.delete(entry.target);
      pump();
    });
    requests.set(el,async()=>{
      const data=await api.files({action:'preview',at:item.id}).catch(()=>null);
      if(active&&data)set(data);
    });
    visibleThumbs.observe(el);
    return ()=>{active=false;visibleThumbs.unobserve(el);waiting.delete(el);requests.delete(el)};
  },[item.id]);
  const Icon=glyphs[item.type];
  return <span data-kind={item.type} ref={ref}>{src?<img src={src} draggable={false} alt=""/>:<Icon size={32}/>}</span>;
}
function Mark({item,preview=false}){
  if(preview&&!item.place&&['photo','video'].includes(item.type))return <Preview item={item}/>;
  const key=item.place||item.type,G=glyphs[key]||File;
  return <span data-kind={key}><G size={item.place?24:32} fill={key==='folder'?'currentColor':'none'} strokeWidth={1.7}/></span>;
}
function Tool({name,icon:Glyph,run,disabled,text=false}){
  return <button type="button" aria-label={name} title={name} onClick={run} disabled={disabled}><Glyph size={22}/>{text&&<span>{name}</span>}</button>;
}
const initial={items:[],crumbs:[]};
const alphabet=new Intl.Collator('ru',{numeric:true});
function ParentColumn({folder,next,open,visit,select,busy,staging}){
  const [rows,set]=useState(),body=useRef(),press=useRef(),ignore=useRef(false);
  const clear=()=>{clearTimeout(press.current?.timer);press.current=null};
  useEffect(()=>{
    let live=true;
    api.files({action:'column',at:folder.id}).then(result=>{
      if(live)set(result?.items?.slice().sort((a,b)=>Number(b.type==='folder')-Number(a.type==='folder')||alphabet.compare(a.name,b.name))||null);
    }).catch(()=>{if(live)set(null)});
    return ()=>{live=false;clear()};
  },[folder.id]);
  React.useLayoutEffect(()=>{
    const selected=body.current?.querySelector('[aria-current=true]');
    if(selected)selected.scrollIntoView({block:'nearest',inline:'nearest'});
  },[rows,next]);
  return <section className="mfParent" aria-label={folder.name}>
    <button className="mfUp" onClick={()=>visit(folder.id)} disabled={busy} title={folder.name}><ArrowLeft size={17}/><span>{folder.name}</span></button>
    <div ref={body}>
      {rows===null?<p>Папка недоступна</p>:rows===undefined?<p>Загрузка…</p>:rows.map(item=>
        <button key={item.id} data-neighbor={item.name} aria-current={item.name===next} title={item.name}
          disabled={busy||staging&&item.type!=='folder'}
          onPointerDown={e=>{
            clear();ignore.current=false;
            if(!e.isPrimary||e.button||staging||busy)return;
            const s=press.current={x:e.clientX,y:e.clientY};
            s.timer=setTimeout(()=>{
              if(press.current===s){ignore.current=true;select(folder.id,item.name)}
            },holdDelay());
          }}
          onPointerMove={e=>{const s=press.current;if(s&&Math.hypot(e.clientX-s.x,e.clientY-s.y)>10)clear()}}
          onPointerUp={clear} onPointerCancel={clear} onLostPointerCapture={clear}
          onContextMenu={e=>{e.preventDefault();if(!busy&&!staging&&!touchContext(e)){clear();select(folder.id,item.name)}}}
          onClick={e=>{
            if(ignore.current&&e.detail)return;
            if(item.type!=='folder')open(item);
            else visit(item.id);
          }}>
          <Mark item={item}/><span>{item.name}</span>{item.type==='folder'&&<ChevronRight size={15}/>}
        </button>)}
    </div>
  </section>;
}
function useColumns(){
  const [enabled,set]=useState(()=>localStorage.getItem('files.columns')!=='0');
  const measure=()=>innerWidth>=1210?2:innerWidth>=880?1:0;
  const [wide,size]=useState(measure);
  useEffect(()=>{
    const update=()=>size(measure());window.addEventListener('resize',update);
    return ()=>window.removeEventListener('resize',update);
  },[]);
  const change=()=>{localStorage.setItem('files.columns',enabled?'0':'1');set(!enabled)};
  return {enabled,wide,change};
}
export default function MyFiles(){
  const [view,show]=useState(initial),[places,roots]=useState([]),[selected,pick]=useState([]),[busy,lock]=useState(false);
  const [editing,edit]=useState(false);
  const [plan,setPlan]=useState(null);
  const [details,describe]=useState(null),[pageLimit,expand]=useState(480),[librarySort,sortGroup]=useState('date');
  const loading=useRef(null);
  const [grid,layout]=useState(()=>localStorage.getItem('files.grid')==='1'),[sort,order]=useState('name');
  const [search,filter]=useState(null),[dialog,ask]=useState(''),[name,type]=useState(''),[notice,tell]=useState(''),[progress,report]=useState();
  const [deep,setDeep]=useState(false),[found,setFound]=useState(null);
  const searchQueue=useRef(Promise.resolve());
  const active=useRef(false),pending=useRef(false),start=useRef(false),scroll=useRef(),rail=useRef(),input=useRef();
  const favoriteOrigin=useRef(null),locatedSelection=useRef(null),entryDepth=useRef(0),ignore=useRef(false),timer=useRef();
  const {items:listed,crumbs,carry,collection,library,bin}=view,folder=crumbs.at(-1),favorites=collection&&!library&&!bin;
  const items=deep&&search!==null?found?.items||[]:listed;
  useEffect(()=>{
    if(search===null){setDeep(false);setFound(null);return;}
    if(!deep)return;
    let live=true;
    setFound(null);
    const timer=setTimeout(()=>{
      if(!search.trim()){setFound({items:[]});return;}
      searchQueue.current=searchQueue.current.catch(()=>{}).then(async()=>{
        if(!live)return;
        const result=await api.files({action:'find',at:folder?.id,name:search}).catch(()=>null);
        if(live)setFound(result?.items?result:{items:[],error:true});
      });
    },300);
    return ()=>{live=false;clearTimeout(timer)};
  },[search,deep,folder?.id]);
  const [binSort,sortBin]=useState('date');
  const sortKey=bin?binSort:library?librarySort:sort;
  const categories=places.filter(row=>row.library),locations=places.filter(row=>!row.library);
  const homeSections=!folder&&categories.length>0&&search===null;
  const [theme]=useTheme(tell),columns=useColumns();
  const reveal=useRef(null),dragLabel=useRef();
  const [offer,receive]=useState(null);
  const number=columns.enabled&&!collection&&search===null?Math.max(0,Math.min(columns.wide,crumbs.length-entryDepth.current)):0;
  const parents=number?crumbs.slice(-number-1,-1):[];
  const filtered=React.useMemo(()=>{
    const out=items.filter(n=>!search||n.name.toLowerCase().includes(search.toLowerCase().trim()));
    if(folder&&!favorites)out.sort((a,b)=>(bin?0:Number(b.type==='folder')-Number(a.type==='folder'))||
      (sortKey==='size'?b.size-a.size:sortKey==='date'?b.time-a.time:0)||alphabet.compare(a.name,b.name));
    return out;
  },[items,search,sortKey,folder,favorites,bin]);
  const sorted=library&&filtered.length>pageLimit?filtered.slice(0,pageLimit):filtered;
  const more=view.more&&filtered.length<pageLimit;
  useEffect(()=>{
    if(!more||busy||selected.length||dialog||loading.current===folder?.id)return;
    const id=folder.id;
    const timer=setTimeout(async()=>{
      if(active.current)return;
      loading.current=id;
      const page=await api.files({action:'more',at:id}).catch(()=>null);
      if(loading.current===id)loading.current=null;
      show(old=>old.crumbs.at(-1)?.id!==id?old:{...old,more:!!page?.more,
        items:old.items.concat(page?.items||[]),partial:!page?.items});
    },36);
    return ()=>clearTimeout(timer);
  },[view,more,busy,selected,dialog]);
  const count=selected.length,first=items.find(n=>n.id===selected[0]);
  const selecting=!!count||bin&&editing;
  const chosen=React.useMemo(()=>new Set(selected),[selected]);
  function toast(t){clearTimeout(timer.current);tell(t);timer.current=setTimeout(()=>tell(''),feedbackDelay(4200))}
  async function read(at,requested=false,locate=false,selectName){
    const result=await api.files(locate?{action:'locate',ids:selected}:requested?{action:'requested'}:{action:'list',at});
    if(!result?.items)throw Error(result?.error);
    const place=!locate&&places.find(row=>row.id===at);
    if(!result.crumbs.length){
      roots(result.items);entryDepth.current=0;favoriteOrigin.current=null;
    }else if(requested||place||result.collection){
      favoriteOrigin.current=null;entryDepth.current=result.crumbs.length;
    }else if(collection||locate){
      favoriteOrigin.current=places.find(row=>row.place===(library||'favorites'))?.id;
      entryDepth.current=result.crumbs.length;
    }else if(result.crumbs.length<entryDepth.current){
      entryDepth.current=1;favoriteOrigin.current=null;
    }
    const child=selectName&&result.items.find(row=>row.name===selectName);
    const prev=crumbs.findIndex(c=>c.id===at);
    reveal.current=child?.name||(prev>=0?crumbs[prev+1]?.name:null);
    // Back returns to the source collection while the automatic highlight is untouched.
    const marked=child?[child.id]:[];
    locatedSelection.current=locate&&child?marked:null;
    expand(480);edit(false);show(result);pick(marked);filter(null);
    if(selectName&&!child)toast(errors.missing);
    if(scroll.current)scroll.current.scrollTop=0;
    return child;
  }
  React.useLayoutEffect(()=>{
    if(!reveal.current||!scroll.current)return;
    const i=sorted.findIndex(n=>n.name===reveal.current);
    reveal.current=null;
    const row=scroll.current.querySelector('[data-file-index="'+i+'"]');
    row?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[sorted]);
  async function openFile(item){
    if(carry||active.current)return;
    const r=await api.files({action:'open',ids:[item.id]}).catch(()=>null);
    if(!r?.ok&&r?.error!=='cancelled')toast(errors[r?.error]||'Не удалось открыть файл');
  }
  async function run(action,at=folder?.id,selectName){
    if(active.current){if(action==='requested')pending.current=true;return}
    reset();active.current=true;lock(true);ask('');tell('');dismissKeys();
    try{
      if(['list','root','requested','locate','neighbor'].includes(action)){
        const child=await read(action==='root'?null:at,action==='requested',action==='locate',action==='locate'?first?.name:selectName);
        if(action==='neighbor'&&child)ask('actions');
        return;
      }
      if(action==='bin-confirm'){
        if(!plan)return;
        const result=await api.files({action,confirm:plan.confirm});
        setPlan(null);
        await read(at);
        const reason=result?.error==='exists'?'В исходной папке уже есть файл или папка с таким именем':errors[result?.error]||'Не удалось выполнить действие';
        toast(result?.ok?(plan.mode==='restore'?'Восстановлено · ':'Удалено · ')+result.done:
          result?.failed?'Готово · '+result.done+'. Пропущено · '+result.failed+'. '+reason:reason);
        return;
      }
      if(['restore','purge','empty'].includes(action)&&bin){
        const all=action==='empty',mode=all?'purge':action;
        const targets=all?items.map(row=>row.id):selected;
        const prepared=await api.files({action:'bin-plan',at,ids:targets,mode});
        if(!prepared?.ok)return toast(errors[prepared?.error]||'Обновите корзину и повторите выбор');
        setPlan({mode,all,total:targets.length,confirm:prepared.confirm,single:targets.length===1?(all?items[0]:first):null});
        ask('bin');return;
      }
      if(action==='drop-folder'){
        const result=await api.files({action,at,...selectName});
        if(!result?.id)return toast(errors[result?.error]||'Не удалось выбрать папку');
        receive(result);ask('receive');return;
      }
      const acceptingDrop=action==='receive-copy'||action==='receive-move';
      const out=await api.files(acceptingDrop?{action:'accept',mode:action.slice(8),offer:offer.id,at}:{action,at,name,ids:selected});
      if(action==='details'&&out?.ok){describe(out);ask('details');return}
      if(acceptingDrop){
        receive(null);
        if(out?.ok||out?.failed)await read(at);
      }
      if(out?.ok&&['star','unstar'].includes(action)){
        if(collection)await read(at);
        else{
          show({...view,items:items.map(item=>chosen.has(item.id)?{...item,starred:action==='star'}:item)});
          pick([]);
        }
        toast(action==='star'?'Добавлено в избранное':'Удалено из избранного');
        return;
      }
      if(action==='place'||action==='trash'||out?.ok&&['create','rename','clear','move','copy','zip','unzip'].includes(action))
        await read(at);
      if(!out?.ok){
        if(['open','runas','open-with','notepad'].includes(action)&&out?.error==='cancelled')return;
        const reason=errors[out?.error]||'Не удалось выполнить действие';
        toast(out?.failed?'Готово · '+out.done+'. Пропущено · '+out.failed+'. '+reason:reason);
      }else if(out.warning)toast('Действие выполнено. '+errors[out.warning]);
      else if(action==='pin'){pick([]);toast(out.status==='exists'?'Ярлык уже на главном экране':'Ярлык добавлен на главный экран')}
      else if(acceptingDrop||action==='place'||action==='trash')toast('Готово · '+out.done);
      else if(['share','open','runas','open-with','notepad'].includes(action))pick([]);
    }catch(e){toast(errors[e.message]||'Не удалось открыть папку')}
    finally{
      report(null);active.current=false;lock(false);
      if(pending.current){pending.current=false;run('requested')}
    }
  }
  function dismissDialog(){
    if(dialog==='bin'){api.files({action:'bin-dismiss'});setPlan(null)}
    if(dialog==='receive'&&offer){
      api.files({action:'decline',offer:offer.id});receive(null);
    }
    ask('');
  }
  const back=()=>{
    if(reset()||dismissKeys()||busy)return;
    if(dialog==='handlers')ask('actions');
    else if(dialog)dismissDialog();
    else if(selecting&&!(favoriteOrigin.current&&locatedSelection.current===selected&&crumbs.length===entryDepth.current)){edit(false);pick([])}
    else if(search!==null)filter(null);
    else if(folder&&favoriteOrigin.current&&crumbs.length===entryDepth.current)run('list',favoriteOrigin.current);
    else if(folder)run(crumbs.length>Math.max(1,entryDepth.current)?'list':'root',crumbs.at(-2)?.id);
    else if(carry)run('clear');
    else api.files({action:'close'});
  };
  useEffect(()=>{
    if(!start.current){start.current=true;run('root')}
    return ()=>clearTimeout(timer.current);
  },[]);
  useEffect(()=>{
    const key=e=>{if(e.key==='Escape'||e.key==='BrowserBack'){e.preventDefault();back()}};
    window.addEventListener('keydown',key);
    const off=api.listen(msg=>{
      if(msg==='back')back();
      if(msg?.typography)applyText(msg.typography);
      if(msg?.folderRequested)run('requested');
      if(msg?.fileProbe){
        const {x,y,token}=msg.fileProbe;
        const cell=document.elementFromPoint(x,y)?.closest('[data-file-index]');
        const item=cell&&scroll.current?.contains(cell)?sorted[Number(cell.dataset.fileIndex)]:null;
        const ready=folder&&!collection&&!busy&&!carry&&!dialog&&!count;
        api.files({action:'drop-hit',token,at:ready?folder.id:null,target:item?.type==='folder'?item.id:null}).catch(()=>{});
      }
      if(msg?.fileOffer){
        if(msg.fileOffer.at===folder?.id&&!busy&&!carry&&!dialog&&!count){
          dismissKeys();receive(msg.fileOffer);ask('receive');
        }else{
          api.files({action:'decline',offer:msg.fileOffer.id});
          toast('Завершите выбор в этой папке и повторите перенос');
        }
      }
      if(msg?.fileDelivered&&!busy&&!dialog&&!carry){
        if(msg.fileDelivered==='move')run('list');
        else pick([]);
      }
      if(msg?.fileProgress)report(msg.fileProgress);
      if(msg?.fileStopping)toast('Остановка после текущего файла');
    });
    return ()=>{off();window.removeEventListener('keydown',key)};
  });
  React.useLayoutEffect(()=>{
    const node=rail.current;
    if(!node)return;
    const reveal=()=>{node.scrollLeft=node.scrollWidth};
    reveal();
    const observer=new ResizeObserver(reveal);observer.observe(node);
    return ()=>observer.disconnect();
  },[crumbs]);
  function prompt(mode){type(mode==='rename'?first.name:mode==='zip'?(count===1?first.name:'Архив')+'.zip':
    mode==='unzip'?first.name.replace(/\.zip$/i,'')+' (распаковано)':'');ask(mode)}
  const selectable=!!folder&&!carry&&!busy;
  const limit=1000;
  const full=count===Math.min(limit,sorted.length);
  const choose=id=>{
    if(count>=limit&&!selected.includes(id))return toast('Можно выбрать до 1000 объектов');
    pick(old=>old.includes(id)?old.filter(k=>k!==id):[...old,id]);
  };
  const {controls,reset,capture}=useFileDrag({
    list:scroll,label:dragLabel,ignore,items:sorted,selected,pick,limit,toast,
    onHold:()=>{if(!bin)ask('actions')},
    canLift:selectable&&!bin&&!favorites,local:!!folder&&!collection,
    release:(ids,target,e)=>{
      if(target)return run('drop-folder',folder.id,{ids,target});
      api.files({action:'drop',ids,x:Math.round(e.screenX),y:Math.round(e.screenY)})
        .then(r=>{if(!r?.ok)toast('Перетащите в другую открытую папку «Моих файлов»')})
        .catch(()=>toast('Не удалось передать файлы'));
    }
  });
  function gesture(item,index){
    return {
      ...controls(item,index,selectable),
      onContextMenu:e=>{
        e.preventDefault();
        if(!selectable||touchContext(e))return;
        reset();
        if(bin)return choose(item.id);
        if(!chosen.has(item.id))pick([item.id]);
        ask('actions');
      },
      onClick:async e=>{
        if(ignore.current&&e.detail){ignore.current=false;return}
        if(count||bin)return choose(item.id);
        if(item.type==='folder'||item.type==='collection')return run('list',item.id);
        return openFile(item);
      }
    };
  }
  const info={create:'Создать папку',rename:'Переименовать',trash:'Переместить в корзину?',move:'Переместить сюда?',zip:'Создать ZIP-архив',unzip:'Распаковать в новую папку'};
  const unstar=count>0&&items.every(n=>!chosen.has(n.id)||n.starred);
  const accepting=['create','rename','zip','unzip'].includes(dialog);
  // On a long press the original column can disappear. Chromium may then
  // deliver the release click to an entirely different row under the finger.
  return <div className="myFiles" data-theme={theme}
    {...capture}
    onPointerDownCapture={e=>{
      capture.onPointerDownCapture(e);
      if(dialog==='actions'&&!e.target.closest('.mfMore'))ask('');
    }}
    onClickCapture={e=>{
      if(ignore.current&&(e.detail||touchContext(e))){e.preventDefault();e.stopPropagation();ignore.current=false}
    }}>
    <aside><h1>Мои файлы</h1>
      <button aria-current={!folder} disabled={busy} onClick={()=>run('root')}><Home/>Главная</button>
      {[...categories,...locations].map(item=><React.Fragment key={item.id}>
        {categories.length>0&&item===locations[0]&&<h2>Папки и диски</h2>}
        <button aria-current={!!folder&&(item.library?library===item.place:favorites?item.place==='favorites':!library&&folder.name===item.name)} disabled={busy||!!carry&&item.place==='recycle'} onClick={()=>run('list',item.id)}><Mark item={item}/><span>{item.name}</span></button></React.Fragment>)}
    </aside>
    <main>
      <header>
        <Tool name="Назад" icon={ArrowLeft} run={back}/>
        {selecting?<><strong>Выбрано · {count}</strong><button onClick={()=>pick(full?[]:sorted.slice(0,limit).map(n=>n.id))}>{full?'Снять выбор':sorted.length>limit?'Первые 1000':'Все'}</button><Tool name="Отмена выбора" icon={X} run={()=>{edit(false);pick([])}}/></>:
        search!==null?<><input type="search" placeholder={deep?"Искать в подпапках":library?"Искать в категории":"Искать в папке"} aria-label="Поиск в папке" ref={input} value={search} onChange={e=>{pick([]);filter(e.target.value)}}/>
          {folder&&!collection&&<button aria-label="Искать в подпапках" aria-pressed={deep} title="Искать в подпапках" onClick={()=>{pick([]);setDeep(!deep)}}><Folder size={20}/></button>}
          <Tool name="Отмена поиска" icon={X} run={()=>filter(null)}/></>:
        <><strong>{folder?.name||'Мои файлы'}</strong><Tool name="Поиск" icon={Search} run={()=>{filter('');requestAnimationFrame(()=>input.current?.focus())}}/>
          <Tool name={grid?'Список':'Сетка'} icon={grid?List:LayoutGrid} run={()=>{localStorage.setItem('files.grid',grid?'0':'1');layout(!grid)}}/>
          <Tool name="Ещё" icon={MoreVertical} run={()=>ask('menu')}/></>}
      </header>
      {folder&&<nav ref={rail}><Tool name="Главная" icon={Home} run={()=>run('root')}/>{crumbs.map(c=><React.Fragment key={c.id}><ChevronRight size={16}/><button onClick={()=>run('list',c.id)}>{c.name}</button></React.Fragment>)}</nav>}
      <div className="mfPanes" data-columns={number}>
      {parents.map((parent,i)=><ParentColumn key={parent.id} folder={parent} next={(parents[i+1]||folder).name}
        open={openFile} visit={id=>run('list',id)} select={(id,name)=>{ignore.current=true;run('neighbor',id,name)}}
        busy={busy||!!count} staging={!!carry}/>)}
      <div className="mfRows" ref={scroll} data-grid={grid} data-root={!folder}>
        {deep&&search!==null&&<div className="mfLoad" role="status">{!found?'Поиск в подпапках…':found.error?'Не удалось выполнить поиск':found.limited?'Поиск ограничен. Уточните запрос.':'Поиск в подпапках'}</div>}
        {bin&&<div className="mfBinSummary" role="status">
          {busy?(plan?'Выполнение…':'Загрузка…'):<>Объектов · {sorted.length}　{format(sorted.reduce((sum,n)=>sum+n.size,0))}</>}
          {!!view.skipped&&<small>Недоступно · {view.skipped}. Эти объекты останутся в корзине.</small>}
        </div>}
        {homeSections&&<>
          <div className="mfCategories">
            {categories.map(item=><button key={item.id} disabled={busy} data-library={item.place} onClick={()=>run('list',item.id)}>
              <Mark item={item}/><span>{item.name}</span>{item.place==='recent'&&<ChevronRight size={18}/>}
            </button>)}
          </div><h2>Папки и диски</h2>
        </>}
        {sorted.map((item,index)=>homeSections&&item.library?null:<button key={item.id} data-file-index={index} title={item.name} aria-pressed={selecting?chosen.has(item.id):undefined}
          disabled={busy||!!carry&&(item.place==='recycle'||!['folder','collection'].includes(item.type))} {...gesture(item,index)}>
          {selecting&&<i>{chosen.has(item.id)&&<Check size={16}/>}</i>}<Mark item={item} preview={!bin}/>
          <span>{item.name}
            {bin?<><small>{item.parent}</small><small>{new Date(item.time).toLocaleString(formatLocale())} · {format(item.size)}</small></>:item.parent?<small>{item.parent}{library&&'  ·  '+new Date(item.time).toLocaleDateString(formatLocale())+'  ·  '+format(item.size)}</small>:item.total?<><progress value={item.total-item.free} max={item.total}/><small>Свободно {format(item.free)} из {format(item.total)}</small></>:item.time?
            <small>{new Date(item.time).toLocaleDateString(formatLocale())}{item.type!=='folder'?'  ·  '+format(item.size):''}</small>:null}</span>
          {item.starred&&<Star className="mfStar" size={17} fill="currentColor" aria-label="В избранном"/>}
          {!bin&&(item.type==='folder'||item.type==='collection')&&<ChevronRight size={17}/>}
        </button>)}
        {(view.more||filtered.length>sorted.length)&&(more?<div role="status" className="mfLoad">Поиск файлов…</div>:
          <button className="mfLoad" onClick={()=>expand(pageLimit+480)}>Показать ещё</button>)}
        {view.partial&&<div className="mfLoad">Загрузка прервана. Обновите список.</div>}
        {!sorted.length&&!view.more&&!view.partial&&<p>{busy?'Загрузка…':search?'Ничего не найдено':bin?'Корзина пуста':'Здесь пока нет файлов'}</p>}
      </div>
      </div>
      {progress?<footer><span className="fileStep"><span>{stepText(progress)} · {progress.name}</span>
        <TransferMeter state={progress}/></span>
        {canStop(progress)&&<button onClick={()=>api.files({action:'cancel'})}>{progress.percent==null?'Остановить после этого':'Остановить'}</button>}</footer>:
        carry?<footer><button onClick={()=>run('clear')}>Отмена</button><span>Выбрано · {carry.count}</span>
          <button disabled={!folder||collection||busy} onClick={()=>carry.action==='move'?ask('move'):run('place')}>{carry.action==='move'?'Переместить сюда':'Копировать сюда'}</button></footer>:
        bin&&selecting?<footer className="mfActions">
          <Tool text name="Восстановить" icon={Undo2} disabled={busy||!count} run={()=>run('restore')}/>
          <Tool text name="Удалить" icon={Trash2} disabled={busy||!count} run={()=>run('purge')}/>
        </footer>:!!count&&<footer className="mfActions">
          {favorites?<>{count===1&&<Tool text name="Расположение" icon={Folder} run={()=>run('locate')}/>}</>:<>
            <Tool text name="Переместить" icon={FolderInput} run={()=>run('move')}/>
            <Tool text name="Копировать" icon={Copy} run={()=>run('copy')}/>
            {count<=48&&!items.some(n=>n.type==='folder'&&chosen.has(n.id))&&<Tool text name="Поделиться" icon={Share2} run={()=>run('share')}/>}
            <Tool text name="В корзину" icon={Trash2} run={()=>prompt('trash')}/>
          </>}
          <Tool text name="Ещё" icon={MoreVertical} run={()=>ask('actions')}/>
        </footer>}
    </main>
    <span ref={dragLabel} className="mfDragging" hidden/>
    {notice&&<div className="mfToast" role="status">{notice}</div>}
    {dialog&&<div className="mfCover" data-popover={dialog==='actions'||undefined} onClick={e=>{if(e.target===e.currentTarget)dismissDialog()}}>
      {dialog==='bin'&&plan?<section className="mfDetails mfConfirmBin" role="alertdialog" aria-label={plan.mode==='restore'?'Восстановление':'Удаление навсегда'}>
        <h3>{plan.all?'Очистить корзину?':plan.mode==='restore'?'Вернуть на прежнее место?':'Удалить навсегда?'}</h3>
        {plan.single?<><strong>{plan.single.name}</strong><small>{plan.single.parent}</small></>:<strong>Объектов · {plan.total}</strong>}
        <p>{plan.mode==='restore'?'Существующие файлы и папки будут пропущены.':'Восстановить удалённые объекты из корзины будет нельзя.'}</p>
        <div><button onClick={dismissDialog}>Отмена</button><button data-purge={plan.mode==='purge'} onClick={()=>run('bin-confirm')}>
          {plan.mode==='restore'?'Восстановить':plan.all?'Очистить':'Удалить'}</button></div>
      </section>:dialog==='details'&&details?<section className="mfDetails" role="dialog" aria-label="Сведения">
        <h3>Сведения</h3>
        <strong>{details.name}</strong>
        <dl>{[['Расположение',details.location],['Размер',details.size==null?null:format(details.size)],
          ['Создан',new Date(details.created).toLocaleString(formatLocale())],['Изменён',new Date(details.modified).toLocaleString(formatLocale())]].map(([title,value])=>
          value!=null&&<React.Fragment key={title}><dt>{title}</dt><dd>{value}</dd></React.Fragment>)}</dl>
        <div>{collection&&<button onClick={()=>run('locate')}>К файлу</button>}<button onClick={dismissDialog}>Готово</button></div>
      </section>:dialog==='receive'&&offer?<section className="mfReceive" role="dialog" aria-label="Передача файлов">
        <strong>{offer.count===1?offer.name:'Объектов · '+offer.count} → {offer.folder||folder?.name}</strong>
        <Tool text name="Копировать сюда" icon={Copy} run={()=>run('receive-copy')}/>
        <Tool text name="Переместить сюда" icon={FolderInput} run={()=>run('receive-move')}/>
        <Tool text name="Отмена" icon={X} run={dismissDialog}/>
      </section>:dialog==='handlers'&&count===1?<section className="mfMore" role="menu" aria-label="Открыть с помощью">
        <Tool text name="Назад" icon={ArrowLeft} run={()=>ask('actions')}/>
        <Tool text name="Блокнот" icon={FileText} run={()=>run('notepad')}/>
        <Tool text name="Выбрать приложение Windows" icon={AppWindow} run={()=>run('open-with')}/>
      </section>:dialog==='actions'?<section className="mfMore" role="menu">
        {count===1&&first&&<>
          <Tool text name="Открыть" icon={first.type==='folder'?Folder:File} run={()=>first.type==='folder'?run('list',first.id):run('open')}/>
          {first.type!=='folder'&&canRunAs(first.name)&&<Tool text name="Запуск от имени администратора" icon={Shield} run={()=>run('runas')}/>}
          {first.type!=='folder'&&<Tool text name="Открыть с помощью" icon={AppWindow} run={()=>ask('handlers')}/>}
          <Tool text name="Закрепить на рабочем столе" icon={Home} run={()=>run('pin')}/>
          <Tool text name="Выбрать" icon={Check} run={dismissDialog}/>
        </>}
        {!collection&&folder&&count>0&&<Tool text name="Создать ZIP-архив" icon={Folder} run={()=>prompt('zip')}/>}
        {!collection&&folder&&count===1&&/\.zip$/i.test(first?.name||'')&&<Tool text name="Распаковать ZIP" icon={FolderInput} run={()=>prompt('unzip')}/>}
        {count===1&&<Tool text name="Сведения" icon={Info} run={()=>run('details')}/>}
        {count===1&&library&&<Tool text name="Расположение" icon={Folder} run={()=>run('locate')}/>}
        <Tool text name={unstar?'Убрать из избранного':'Добавить в избранное'} icon={unstar?StarOff:Star} run={()=>run(unstar?'unstar':'star')}/>
        {count===1&&!favorites&&<Tool text name="Переименовать" icon={Pencil} run={()=>prompt('rename')}/>}
      </section>:dialog==='menu'?<section role="menu">
        {bin&&<Tool text name="Изменить" icon={Check} disabled={!sorted.length} run={()=>{edit(true);ask('')}}/>}
        {bin&&search===null&&<Tool text name="Очистить корзину" icon={Trash2} disabled={!items.length} run={()=>run('empty')}/>}
        <Tool text name="Новое окно" icon={PanelsTopLeft} run={()=>run('new-window',collection?null:folder?.id)}/>
        {folder&&!collection&&<Tool text name="Создать папку" icon={FolderPlus} run={()=>prompt('create')}/>}
        {folder&&!favorites&&<Tool text name="Сортировка" icon={ArrowDownUp} run={()=>ask('sort')}/>}
        {!bin&&!!columns.wide&&<button role="menuitemcheckbox" aria-checked={columns.enabled} onClick={()=>{columns.change();ask('')}}><Columns3 size={22}/><span>Столбцы</span>{columns.enabled&&<Check size={19}/>}</button>}
        <Tool text name="Обновить" icon={RefreshCw} run={()=>run('list')}/>
        {folder&&!collection&&<Tool text name="Открыть в Проводнике" icon={AppWindow} run={()=>run('explore')}/>}
      </section>:dialog==='sort'?<section role="menu">{Object.entries({name:'Имя',date:bin?'Дата удаления':library==='recent'?'Недавние':'Дата изменения',size:'Размер'}).map(([key,label])=>
        <button key={key} onClick={()=>{(bin?sortBin:library?sortGroup:order)(key);ask('')}}>{label}{sortKey===key&&<Check size={18}/>}</button>)}</section>:
        <form role="dialog" data-input={accepting} aria-label={info[dialog]} onSubmit={e=>{e.preventDefault();run(dialog==='move'?'place':dialog)}}>
          <strong>{info[dialog]}</strong>
          {accepting?<input autoFocus value={name} aria-label="Имя" maxLength={255} onChange={e=>type(e.target.value)}/>:<p>{dialog==='trash'?(count===1?first.name:'Объектов · '+count):'Объектов · '+carry.count+' → '+folder.name}</p>}
          <div><button type="button" onClick={()=>ask('')}>Отмена</button><button disabled={accepting&&!name.trim()}>{({rename:'Готово',create:'Создать',trash:'В корзину',move:'Переместить',zip:'Создать',unzip:'Распаковать'})[dialog]}</button></div>
        </form>}
    </div>}
  </div>;
}
