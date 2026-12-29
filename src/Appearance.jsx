import React,{useEffect,useState} from 'react';
import {Check, X, Moon, Sun, ImagePlus, RotateCcw} from 'lucide-react';
import './appearance.css';
import PhotoEditor from './PhotoEditor';
import {WindowsGallery,WindowsRow,useWindowsLibrary} from './WindowsGallery';
import {frameOf,photoVars} from './photoCrop.mjs';
import {PalettePage,PaletteRow,useWallpaperHues} from './Palette.jsx';
import {savePalette} from './palette.mjs';
import {GridPicker,grids} from './GridPicker';

const wallpapers={sunset:'Закат',aurora:'Сияние',lagoon:'Лагуна',ink:'Графит'};
import {fonts,typography,applyText} from './typography.mjs';
const scaleRules=[['scale','Масштаб рабочего стола',85,110],['icons','Размер значков',75,125]];
const dims={homeCols:6,homeRows:6,drawerCols:6,drawerRows:6};
const defaults={...dims,folderCols:3,folderRows:4,backFirst:false,navLeft:false,navSwipe:false,navCycle:true,pullNotices:false,appsButton:true,homeFinder:false,locked:false,autoAdd:true,labels:true,widgetLabels:false,dimWall:true,wall:'sunset',...typography(),scale:100,icons:100};

const screenMode=()=>innerHeight>innerWidth?'portrait':'landscape';
function gridValues(source,fallback=dims){
  const grid={...fallback};
  for(const key of Object.keys(dims)){
    if(Number.isInteger(source?.[key])&&source[key]>=3&&source[key]<=6)grid[key]=source[key];
  }
  return grid;
}
function orient(value,orientation){
  if(value.orientation===orientation)return value;
  const current=gridValues(value);
  return {...value,...gridValues(value.otherGrid,current),orientation,otherGrid:current};
}
function saved(){
  let p;
  try{p=JSON.parse(localStorage.getItem('tablet.style'))}catch{}
  const value={...defaults};
  if(p?.folderCols===4)value.folderCols=4;
  for(const key of ['backFirst','navLeft','navSwipe','navCycle','pullNotices','appsButton','homeFinder','locked','autoAdd','labels','widgetLabels','dimWall'])if(typeof p?.[key]==='boolean')value[key]=p[key];
  const key=p?.wall||localStorage.getItem('tablet.wall');
  if(Object.hasOwn(wallpapers,key)||key==='custom'||key==='windows')value.wall=key;
  Object.assign(value,typography(p));
  for(const [key,,min,max] of scaleRules){
    if(Number.isInteger(p?.[key]))value[key]=Math.min(max,Math.max(min,p[key]));
  }
  const orientation=['landscape','portrait'].includes(p?.orientation)?p.orientation:screenMode();
  return orient({...value,...gridValues(p),orientation,otherGrid:gridValues(p?.otherGrid,gridValues(p))},screenMode());
}
// Decode older entries (which were stored as bare JPEG blobs) without rewriting them.
async function decodePhoto(source,fresh=false){
  const file=source instanceof Blob?source:source?.file;
  if(!(file instanceof Blob)||!/^image\/(png|jpeg|webp|bmp|avif)$/.test(file.type))throw Error('format');
  const img=await createImageBitmap(file);
  try{
    const scale=Math.min(1,3840/Math.max(img.width,img.height));
    const width=Math.max(1,Math.round(img.width*scale)),height=Math.max(1,Math.round(img.height*scale));
    let picture=file;
    if(fresh){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#18181b';ctx.fillRect(0,0,width,height);
      ctx.drawImage(img,0,0,width,height);
      img.close();
      picture=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
      if(!picture)throw Error('encode');
    }
    return {file:picture,ratio:width/height,frame:frameOf(source.frame)};
  }finally{img.close()}
}
// Keep the user's last photo separate from the last Windows background.
async function imageStore(file,slot){
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('launcherPictures',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('wallpapers');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('wallpapers',file?'readwrite':'readonly');
      const store=tx.objectStore('wallpapers');
      const req=file?store.put(file,slot):store.get(slot);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close()}
}
function useSavedPicture(slot,active,version){
  const [picture,show]=useState(null);
  const revision=React.useRef(0);
  const commit=record=>{
    ++revision.current;
    show({...record,url:URL.createObjectURL(record.file)});
  };
  useEffect(()=>{
    if(!active||!window.indexedDB){show(null);return;}
    let live=true;
    const token=++revision.current;
    imageStore(null,slot).then(async record=>{
      if(!record||!live)return;
      const source=record.file instanceof Blob&&Number.isFinite(record.ratio)&&record.ratio>0
        ?{...record,frame:frameOf(record.frame)}:await decodePhoto(record);
      if(live&&token===revision.current)commit(source);
    }).catch(()=>{});
    return ()=>{live=false};
  },[slot,active,version]);
  useEffect(()=>()=>{if(picture)URL.revokeObjectURL(picture.url)},[picture]);
  return [picture,commit];
}
export function useAppearance(enabled){
  const [prefs,set]=useState(saved);
  const [version,reload]=useState(0);
  const [personal,savePersonal]=useSavedPicture('photo',enabled||prefs.wall==='custom',version);
  const [windows,saveWindows]=useSavedPicture('windows',enabled||prefs.wall==='windows',version);
  const picture=prefs.wall==='windows'?windows:personal;
  const [draft,preview]=useState(null);
  useEffect(()=>{
    if(enabled||!window.BroadcastChannel)return;
    const channel=new BroadcastChannel('tablet.wall-preview');
    channel.onmessage=({data})=>{
      if(!data)return preview(null);
      if(data.file instanceof Blob&&data.ratio>0)preview({...data,url:URL.createObjectURL(data.file)});
    };
    return ()=>channel.close();
  },[enabled]);
  useEffect(()=>()=>{if(draft)URL.revokeObjectURL(draft.url)},[draft]);
  const photo=picture?.url,background=draft||picture;
  const change=patch=>set(p=>({...p,...patch}));
  React.useLayoutEffect(()=>{
    if(!enabled)return;
    const resize=()=>{
      if(innerWidth>0&&innerHeight>0&&innerWidth!==innerHeight)set(p=>orient(p,screenMode()));
    };
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[enabled]);
  useEffect(()=>{
    if(enabled)return;
    const sync=e=>{
      if(e.key==='tablet.style')set(saved());
      if(e.key==='tablet.photoVersion')reload(v=>v+1);
    };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[enabled]);
  useEffect(()=>{
    if(!enabled)return;
    localStorage.setItem('tablet.style',JSON.stringify(prefs));
    localStorage.setItem('tablet.wall',prefs.wall);
  },[prefs,enabled]);
  const applyPhoto=async({file,ratio,systemId},frame)=>{
    const record={file,ratio,systemId,frame:frameOf(frame)};
    await imageStore(record,systemId?'windows':'photo');
    (systemId?saveWindows:savePersonal)(record);
    change({wall:systemId?'windows':'custom'});
    localStorage.setItem('tablet.photoVersion',String(Date.now()));
  };
  const {font,icons,scale}=prefs;
  const wall=prefs.wall==='windows'?'custom':prefs.wall;
  const {fontSize,bold}=prefs;
  React.useLayoutEffect(()=>{
    applyText({font,fontSize,bold});
  },[font,fontSize,bold]);
  useEffect(()=>{
    if(enabled&&location.hash==='#desktop')window.androidShell?.preferences?.('typography-update',{font,fontSize,bold})?.catch(()=>{});
  },[enabled,font,fontSize,bold]);
  const style={'--darkWallTint':prefs.dimWall?'#0a0b1c26':'transparent','--uiScale':scale/100,'--iconScale':icons/100,
    '--insetX':Math.max(0,100-scale)*.5+'%', '--insetY':13.2+(100-scale)*.365+'%',
    ...photoVars(background?.url,background?.ratio,background?.frame)};
  for(const key of Object.keys(dims))style['--'+key]=prefs[key];
  const hues=useWallpaperHues(enabled,wall,photo,picture?.frame);
  const mat=(draft||wall==='custom')&&style['--matOpacity']>0;
  return {prefs,change,mat,changeType:value=>change(typography(value)),applyPhoto,personal,windows,style,hues,wall:draft?'custom':wall==='custom'&&!photo?'sunset':wall};
}
export function Appearance({appearance,theme,toggleTheme,close,notify,area,setArea}){
  const {prefs,change,applyPhoto,personal,windows}=appearance;
  const library=useWindowsLibrary(!area||area==='windows'||!!area?.photo?.systemId);
  const [busy,setBusy]=useState(false);
  if(area?.photo)return <PhotoEditor source={area.photo} peek={!!area.peek} preview={peek=>setArea({...area,peek})} back={()=>setArea(area.photo.systemId?'windows':'')} apply={applyPhoto}/>;
  if(area==='windows')return <WindowsGallery library={library} saved={windows}
    selected={prefs.wall==='windows'} back={()=>setArea('')} edit={image=>setArea({photo:image})}
    decode={file=>decodePhoto(file,true)}/>;
  if(area==='palette')return <PalettePage hues={appearance.hues} back={()=>setArea(null)} notify={notify}/>;
  if(area)return <GridPicker key={prefs.orientation} area={area} prefs={prefs} change={change} back={()=>setArea(null)}/>;
  return <section className="personal glass" role="dialog" aria-label="Обои и стиль">
    <header><strong>Обои и стиль</strong><div className="grow"/>
      <button aria-label="Закрыть" onClick={close}><X size={20}/></button>
    </header>
    <div className="gridChoices">{Object.entries(grids).map(([key,label])=>
      <button key={key} onClick={()=>setArea(key)}>{label}<b>{prefs[key+'Cols']} × {prefs[key+'Rows']}　›</b></button>)}</div>
    <h3>Обои</h3>
    <div className="swatches">
      {Object.entries(wallpapers).map(([key,label])=>
        <button key={key} className={key} title={label} aria-label={label} aria-pressed={prefs.wall===key}
          onClick={()=>change({wall:key})}>{prefs.wall===key&&<Check/>}</button>)}
      {personal&&<button style={{backgroundImage:`url("${personal.url}")`}} className="custom" aria-label="Моё фото" aria-pressed={prefs.wall==='custom'} onClick={()=>setArea({photo:personal})}>{prefs.wall==='custom'&&<Check/>}</button>}
    </div>
    <WindowsRow library={library} selected={prefs.wall==='windows'} open={()=>setArea('windows')}/>
    <label className="own"><ImagePlus size={19}/>{busy?'Загрузка…':'Выбрать изображение'}
      <input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,image/bmp,image/avif"
        onChange={async e=>{
          const file=e.target.files[0];e.target.value='';if(!file)return;
          setBusy(true);
          const input=e.target;
          try{
            const image=await decodePhoto(file,true);
            if(input.isConnected)setArea({photo:image});
          }catch{if(input.isConnected)notify('Не удалось загрузить обои. Попробуйте JPG или PNG.')}finally{setBusy(false)}
        }}/>
    </label>
    <PaletteRow open={()=>setArea('palette')}/>
    <h3>Тема лаунчера</h3>
    <div className="themePicker" role="group" aria-label="Тема лаунчера и Windows">
      <button aria-pressed={theme==='light'} onClick={()=>toggleTheme('light')}><Sun size={19}/>Светлая</button>
      <button aria-pressed={theme==='dark'} onClick={()=>toggleTheme('dark')}><Moon size={19}/>Тёмная</button>
    </div>
    <button className="dimWall" role="switch" aria-checked={prefs.dimWall} onClick={()=>change({dimWall:!prefs.dimWall})}>
      Затемнять обои в тёмной теме<i/>
    </button>
    <h3>Шрифт</h3>
    <div className="fonts">{fonts.map(font=>
      <button key={font} style={{fontFamily:font}} aria-pressed={prefs.font===font} onClick={()=>change({font})}>{font}</button>)}
    </div>
    <button className="typeLink" onClick={()=>window.androidShell?.preferences('typography').then(ok=>{if(!ok)notify('Не удалось открыть настройки шрифта')})}>
      Размер и стиль шрифта<span>{prefs.fontSize}%　›</span>
    </button>
    {scaleRules.map(([key,label,min,max])=><label className="adjust" key={key}>
      <span>{label}<b>{prefs[key]}%</b></span>
      <input aria-label={label} type="range" min={min} max={max} step={5} value={prefs[key]} onChange={e=>change({[key]:Number(e.target.value)})}/>
    </label>)}
    <footer>
      <button onClick={()=>{savePalette();change(defaults)}}><RotateCcw size={16}/>Сбросить</button>
      <button onClick={close}>Готово</button>
    </footer>
  </section>;
}
