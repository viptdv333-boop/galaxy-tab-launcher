import React,{useState} from 'react';
import {Check} from 'lucide-react';
import {colors,channels,packed,folderColor} from './folderColor.mjs';
import './folder-design.css';

function Spectrum({tone,update}){
  const color=folderColor(packed(tone)).slice(0,7);
  function point(e){
    const r=e.currentTarget.getBoundingClientRect();
    const clamp=x=>Math.max(0,Math.min(x,1));
    update({...tone,s:clamp((e.clientX-r.left)/r.width),v:1-clamp((e.clientY-r.top)/r.height)});
  }
  return <div className="folderSpectrum">
    <div className="folderField" aria-label="Насыщенность и яркость" role="group"
      style={{'--pure':'hsl('+tone.h+' 100% 50%)'}}
      onPointerDown={e=>{if(e.button===0&&e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);point(e)}}}
      onPointerMove={e=>{if(e.isPrimary&&e.currentTarget.hasPointerCapture(e.pointerId))point(e)}}>
      <span style={{left:tone.s*100+'%',top:(1-tone.v)*100+'%',background:color}}/>
    </div>
    <input type="range" min="0" max="359" aria-label="Оттенок" value={Math.round(tone.h)}
      onChange={e=>update({...tone,h:+e.target.value})}/>
    {['s','v'].map((k,i)=><input className="folderKeyboard" type="range" key={k} aria-label={i?'Яркость цвета':'Насыщенность'}
      value={Math.round(tone[k]*100)} onChange={e=>update({...tone,[k]:+e.target.value/100})}/>)}
  </div>;
}
export default function FolderDesign({folder,Icon,back,save,keys,applyLabel='Сохранить'}){
  const [name,rename]=useState(folder.name),[tone,update]=useState(()=>channels(folder.color));
  const [custom,expand]=useState(typeof folder.color==='string'),[error,fail]=useState(false),[saving,busy]=useState(false);
  const choice=packed(tone),bg=folderColor(choice),rgb=bg.slice(0,7);
  const preview={...folder,color:choice};
  const active=colors.findIndex(c=>c.slice(0,7)===rgb);
  const apply=async()=>{
    if(saving)return;
    busy(true);fail(false);
    try{
      if(await save({name:name.trim()||'Папка',color:choice})===false)fail(true);
    }catch{fail(true)}
    finally{busy(false)}
  };
  return <section className="folderDesign" role="dialog" aria-modal="true" aria-label="Настройки папки">
    <div className="designPreview" aria-hidden="true"><Icon app={preview}/></div>
    <div className="designSheet">
      <div className="designBody">
        <h2>Настройки папки</h2>
        <input aria-label="Имя папки" placeholder="Имя папки" maxLength={40} value={name}
          onChange={e=>rename(e.target.value)} onPointerDown={keys} onFocus={e=>e.target.select()}
          onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/>
        <div className="folderSwatches" role="group" aria-label="Цвет">
          {colors.map((c,i)=><button key={c} aria-label={'Цвет '+(i+1)} aria-pressed={!custom&&active===i}
            onClick={()=>{update({...channels(i),alpha:tone.alpha});expand(false)}}>
            <i style={{background:c.slice(0,7)}}>{!custom&&active===i&&<Check size={18} strokeWidth={3}/>}</i>
          </button>)}
          <button aria-label="Свой цвет" aria-expanded={custom} onClick={()=>expand(!custom)}><i className="rainbow"/></button>
        </div>
        {custom&&<Spectrum tone={tone} update={update}/>}
        <label className="folderAlpha">
          <span>Непрозрачность <b>{Math.round(tone.alpha*100)}%</b></span>
          <input type="range" min="0" max="100" aria-label="Непрозрачность" value={Math.round(tone.alpha*100)}
            style={{'--tone':rgb}} onChange={e=>update({...tone,alpha:+e.target.value/100})}/>
        </label>
        {error&&<p role="alert">Не удалось сохранить настройки папки</p>}
      </div>
      <footer>
        <button data-cancel-design disabled={saving} onClick={back}>Отмена</button>
        <button data-save-design disabled={saving} onClick={apply}>{applyLabel}</button>
      </footer>
    </div>
  </section>;
}
