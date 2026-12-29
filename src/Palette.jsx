import {sampleMat} from './wallFrames.mjs';
import {effects,extent} from './photoCrop.mjs';
import React,{useState,useLayoutEffect,useEffect} from 'react';
import {ChevronLeft,ChevronRight,Check,Wifi,Bluetooth,Sun,Phone,MessageCircle,Camera,Plane} from 'lucide-react';
import {basic,presets,imageHues,wallpaperChoices,readPalette,savePalette,normalizePalette,paletteKey,paletteVars,iconMatrix} from './palette.mjs';

function usePalette(){
  const [value,set]=useState(readPalette);
  useLayoutEffect(()=>{
    // Settings is a separate application with its own Chromium storage partition.
    if(['#preferences','#files'].includes(location.hash))return window.androidShell?.listen(data=>{
      if(data?.palette)set(normalizePalette(data.palette));
    });
    const sync=e=>{if(e.type===paletteKey||e.key===paletteKey||e.key===null)set(readPalette())};
    window.addEventListener(paletteKey,sync);
    window.addEventListener('storage',sync);
    return ()=>{window.removeEventListener(paletteKey,sync);window.removeEventListener('storage',sync)};
  },[]);
  return value;
}
export function PaletteSync(){
  const palette=usePalette();
  useLayoutEffect(()=>{
    if(location.hash==='#desktop')window.androidShell?.preferences('palette-update',palette).catch(()=>{});
    const root=document.documentElement;
    root.toggleAttribute('data-palette',palette.enabled);
    root.toggleAttribute('data-tinted-icons',palette.enabled&&palette.icons);
    for(const [k,v] of Object.entries(paletteVars(palette.colors))){
      if(palette.enabled)root.style.setProperty(k,v);
      else root.style.removeProperty(k);
    }
  },[palette]);
  if(!palette.enabled||!palette.icons)return null;
  return <svg width="0" height="0" style={{position:'absolute',pointerEvents:'none'}} aria-hidden="true">
    <defs><filter id="paletteGlyph" colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values={iconMatrix(palette.colors)}/>
    </filter></defs>
  </svg>;
}

export function useWallpaperHues(enabled,wall,photo,frame){
  const [sample,setSample]=useState(null);
  useEffect(()=>{
    if(!enabled||wall!=='custom'||!photo||!photo.startsWith('blob:'))return;
    let live=true;
    const image=new Image();
    image.onload=()=>{
      if(!live)return;
      try{
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=48;
        const ctx=canvas.getContext('2d');
        if(frame){
          const w=innerWidth,h=innerHeight;
          const size=extent(w,h,image.width/image.height,frame.zoom);
          ctx.filter=effects.find(([key])=>key===frame.effect)[2];
          ctx.drawImage(image,(w-size.width)*frame.x*48/w,(h-size.height)*frame.y*48/h,size.width*48/w,size.height*48/h);
          sampleMat(ctx,frame,w,h);
        }else ctx.drawImage(image,0,0,48,48);
        setSample({photo,hues:imageHues(ctx.getImageData(0,0,48,48).data)});
      }catch{setSample({photo,hues:presets.ink})}
    };
    image.onerror=()=>{if(live)setSample({photo,hues:presets.ink})};
    image.src=photo;
    return ()=>{live=false;image.onload=image.onerror=null};
  },[enabled,wall,photo,frame]);
  const hues=wall==='custom'?(sample&&sample.photo===photo?sample.hues:null):presets[wall];
  useEffect(()=>{
    if(!enabled||!hues)return;
    const old=readPalette();
    if(old.enabled&&old.mode==='wall')savePalette({...old,colors:wallpaperChoices(hues)[old.index]});
  },[enabled,hues]);
  return hues;
}

function Chip({colors,chosen}){
  return <i className="paletteChip" style={paletteVars(colors)}>
    {chosen&&<Check size={18} strokeWidth={3}/>}
  </i>;
}
export function PaletteRow({open}){
  const value=usePalette();
  return <button className="paletteRow" onClick={open}>
    <Chip colors={value.enabled?value.colors:[215,215]}/>Палитра цветов<ChevronRight size={19}/>
  </button>;
}
function Switch({checked,onClick,children,label}){
  return <button className="paletteSwitch" role="switch" aria-label={label} aria-checked={checked} onClick={onClick}>
    {children}<i/>
  </button>;
}
export function PalettePage({hues,back,notify}){
  const [draft,set]=useState(readPalette);
  const update=patch=>set(old=>({...old,...patch}));
  const {mode,index,enabled,icons}=draft;
  const choices=mode==='basic'?basic:wallpaperChoices(hues||presets.ink);
  const colors=choices[index];
  const apply=()=>{
    try{savePalette({...draft,colors});back()}catch{notify('Не удалось сохранить палитру')}
  };
  return <section className="personal glass palettePage" role="dialog" aria-label="Палитра цветов"
    style={paletteVars(enabled?colors:[215,215])}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Палитра цветов</strong></header>
    <Switch checked={enabled} onClick={()=>update({enabled:!enabled})} label="Палитра цветов">{enabled?'Включено':'Выключено'}</Switch>
    <div className="palettePreview" aria-hidden="true">
      <div><div className="paletteKeys"><i><Wifi/></i><i><Bluetooth/></i><i><Plane/></i></div>
        <div className="paletteSun"><Sun size={15}/></div></div>
      <div><div className="paletteCalendar">{new Date().getDate()}</div>
        <div className={'paletteApps'+(enabled&&icons?' tinted':'')}><i><Phone/></i><i><MessageCircle/></i><i><Camera/></i></div></div>
    </div>
    {enabled?<><div className="paletteTabs" role="group" aria-label="Источник цветов">
      {['wall','basic'].map((m,i)=><button key={m} aria-pressed={mode===m}
        onClick={()=>{if(mode!==m)update({mode:m,index:0})}}>{i?'Основные цвета':'Цвета обоев'}</button>)}
    </div>
    <div className="paletteChoices" role="group" aria-label="Варианты палитры">
      {choices.map((pair,i)=><button key={mode+i} aria-pressed={index===i} aria-label={'Палитра '+(i+1)}
        onClick={()=>update({index:i})}><Chip colors={pair} chosen={index===i}/></button>)}
    </div>
    <Switch checked={icons} onClick={()=>update({icons:!icons})} label="Применить палитру к значкам">Применить палитру к значкам</Switch></>:
    <p>Выберите цвета обоев или основные цвета для кнопок, переключателей и значков.</p>}
    <footer><button disabled={enabled&&mode==='wall'&&!hues} onClick={apply}>Применить</button></footer>
  </section>;
}
