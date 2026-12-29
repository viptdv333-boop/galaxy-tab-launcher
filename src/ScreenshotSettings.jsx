import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Check,FolderOpen} from 'lucide-react';

const items=[
  ['toolbar','Показывать панель после съёмки','Захват с прокруткой, правка, метки и отправка.'],
  ['hideBars','Скрывать панели на снимках','Убирать строку состояния и нижнюю панель, когда они видны.'],
  ['original','Сохранять оригинал после правки','Изменённый снимок сохраняется отдельным файлом.']
];
export function ScreenshotSettings({back,question,ask,tell,scroll}){
  const [prefs,set]=useState(),[busy,block]=useState(false);
  const pending=useRef(false),live=useRef(false);
  const format=question?.shotFormat;
  async function update(key,value){
    if(pending.current)return;
    pending.current=true;block(true);
    const result=await window.androidShell.preferences('screenshots',key?{key,value}:undefined).catch(()=>null);
    pending.current=false;
    if(!live.current)return;
    block(false);
    if(result?.format){
      set(result);
      if(key==='format')ask(null);
    }else if(key)tell('Не удалось сохранить настройку снимков.');
    else set(null);
  }
  useEffect(()=>{live.current=true;update();return ()=>{live.current=false}},[]);
  useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[format]);
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{format?'Формат снимков':'Снимки экрана'}</header>;
  if(!prefs)return <>{header}{prefs===null?<button className="prefRow" onClick={()=>update()}>Повторить загрузку</button>:<p>Загрузка…</p>}</>;
  if(format)return <div className="taskbarPage shotPrefs">{header}
    <section role="radiogroup" aria-label="Формат снимков">
      {['png','jpg'].map(ext=><div className="prefLine" key={ext}>
        <button className="prefRow" role="radio" aria-checked={prefs.format===ext} disabled={busy} data-ext={ext} onClick={()=>update('format',ext)}>
          <i>{prefs.format===ext&&<Check size={15} strokeWidth={3}/>}</i>{ext.toUpperCase()}
        </button></div>)}
    </section>
    <p>PNG сохраняет чёткость мелкого текста. JPG обычно занимает меньше места на фотографиях.</p>
  </div>;
  return <div className="taskbarPage shotPrefs">{header}
    <section>
      {items.map(([key,title,info])=><div className="prefLine" key={key}>
        <button className="prefRow" disabled={busy} onClick={()=>update(key,!prefs[key])}>
          <span>{title}<small>{key==='original'&&!prefs.original?'Правка заменит исходный файл снимка.':info}</small></span>
        </button>
        <button role="switch" aria-label={title} data-shot={key} aria-checked={prefs[key]} disabled={busy}
          onClick={()=>update(key,!prefs[key])}><i/></button>
      </div>)}
    </section>
    <section>
      <div className="prefLine"><button className="prefRow" data-format disabled={busy} onClick={()=>ask({shotFormat:true})}>
        <span>Формат<small>{prefs.format.toUpperCase()}</small></span><ChevronRight size={18}/></button></div>
      <div className="prefLine"><button className="prefRow" data-folder disabled={busy} onClick={()=>update('folder','choose')}>
        <span>Сохранять снимки в папке<small dir="auto">{prefs.folder}</small></span><FolderOpen size={19}/></button></div>
      {prefs.custom&&<div className="prefLine"><button className="prefRow" data-reset disabled={busy} onClick={()=>update('folder','reset')}>Вернуть папку по умолчанию</button></div>}
    </section>
    <p>Для выделения области нажмите кнопку снимка в нижней панели или Win + Shift + S. Копия также попадёт в буфер обмена.</p>
  </div>;
}
