import React,{useEffect,useState} from 'react';
import {ChevronLeft,Check} from 'lucide-react';
import {languages,useLocale,selectLocale} from './locale.mjs';
export default function LanguageSettings({back,tell}){
  const current=useLocale(),[windows,setWindows]=useState(null),[busy,wait]=useState(false);
  const [mode,setMode]=useState(null);
  useEffect(()=>{
    const refresh=()=>window.androidShell.localeMode().then(setMode).catch(()=>{});
    refresh();return window.androidShell.onLocale(refresh);
  },[]);
  useEffect(()=>{let live=true;window.androidShell.windowsLanguages().then(v=>{if(live)setWindows(v)}).catch(()=>{if(live)setWindows([])});return ()=>{live=false}},[]);
  const display=new Intl.DisplayNames([current],{type:'language'});
  const label=tag=>{try{return display.of(tag)||tag}catch{return tag}};
  const change=async code=>{
    if(busy||code===mode)return;
    wait(true);
    try{
      if(await selectLocale(code))setMode(code);
      else tell('Не удалось сохранить настройки');
    }catch{tell('Не удалось сохранить настройки')}
    finally{wait(false)}
  };
  return <div className="pointerPage inputPage">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Язык интерфейса</header>
    <section><button className="prefRow" aria-pressed={mode==='system'} disabled={busy} onClick={()=>change('system')}>
      <span>Как в Windows</span>{mode==='system'&&<Check/>}</button>
      {languages.map(([code,name])=><button className="prefRow" key={code} aria-pressed={mode===code} disabled={busy} onClick={()=>change(code)}>
      <span>{name}</span>{mode===code&&<Check/>}</button>)}</section>
    <h3>Языки Windows</h3>
    <section>{windows===null?<p>Загрузка…</p>:windows.length?windows.map(tag=><div className="prefRow" key={tag}><span>{label(tag)}<small>{tag}</small></span></div>):<p>Не удалось получить языки Windows</p>}
      <button className="prefRow" onClick={()=>window.androidShell.openSettings('languageInput')}>Языки ввода Windows</button>
    </section>
  </div>;
}
