import React,{useState} from 'react';
import {ChevronLeft,Check,ChevronRight,Wifi,Bluetooth,Plus} from 'lucide-react';
import {useQuickDrag,FloatingQuick} from './QuickDrag';
import './compact-panel.css';
import {accessTools} from './QuickAccess';

const storage='tablet.compactPanel';
const initial=['wifi','bluetooth','mute','dark','orientation','vpn'];
const allowed=new Set([...initial,...accessTools.map(([k])=>k),'airplane','quiet','hotspot','saver','record','autoKeys','secondDisplay','dex','calc','gpd','soundMixer','devices','nightLight','display','battery','notifications','accessibility']);
export const quickChoices=tools=>[['wifi','Wi-Fi',Wifi],['bluetooth','Bluetooth',Bluetooth],...tools.filter(([k])=>allowed.has(k)&&k!=='wifi'&&k!=='bluetooth')];
export function readCompact(){
  let p;
  try{p=JSON.parse(localStorage.getItem(storage))}catch{}
  const keys=Array.isArray(p?.keys)?[...new Set(p.keys.filter(k=>allowed.has(k)))].slice(0,6):[];
  return {keys:keys.length?keys:initial,brightness:p?.brightness===true,media:p?.media===true};
}

export function CompactLink({tools,edit,draft}){
  const choices=quickChoices(tools),prefs=draft||readCompact();
  return <button className="compactLink" onClick={edit} aria-label="Настроить свёрнутую панель">
    <span>Свёрнутая панель<span className="miniTools">{prefs.keys.map(key=>{
      const Icon=choices.find(t=>t[0]===key)?.[2];
      return Icon&&<Icon key={key}/>;
    })}</span></span><ChevronRight/>
  </button>;
}

export function CompactEditor({tools,back,draft,accept}){
  const [prefs,set]=useState(draft||readCompact),[first,select]=useState(''),[pending,replace]=useState('');
  const [error,warn]=useState(false);
  const buttons=quickChoices(tools);
  const {keys}=prefs;
  const apply=next=>{select('');replace('');set(p=>({...p,keys:next}))};
  const {bind,drag}=useQuickDrag(keys,6,apply);
  const swap=key=>{
    if(pending)return apply(keys.map(k=>k===key?pending:k));
    if(!first||key===first){select(first?'':key);return}
    apply(keys.map(k=>k===first?key:k===key?first:k));
  };
  const add=k=>{
    if(first)return apply(keys.map(id=>id===first?k:id));
    if(keys.length<6)return apply([...keys,k]);
    replace(k===pending?'':k);
    root.current.querySelector('.miniOrder')?.scrollIntoView({block:'center'});
  };
  const root=React.useRef();
  const save=()=>{
    if(accept){accept(prefs);back();return}
    try{localStorage.setItem(storage,JSON.stringify(prefs))}
    catch{warn(true);return}
    back();
  };
  return <div className="compactEdit" ref={root}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Свёрнутая панель</strong><div className="grow"/>
      <button className="finishEdit" onClick={save}>Готово</button></header>
    {error&&<p role="alert">Не удалось сохранить изменения.</p>}
    <h3>Над уведомлениями</h3>
    <div className="miniPrefs">
      {[['brightness','Показывать яркость'],['media','Устройства и вывод звука']].map(([k,label])=>
        <button key={k} role="switch" aria-checked={prefs[k]} onClick={()=>set(p=>({...p,[k]:!p[k]}))}>{label}<i/></button>)}
    </div>
    <h3>Быстрые кнопки · {keys.length}/6</h3>
    <FloatingQuick drag={drag} tools={buttons}/>
    <div className="miniOrder" data-quick-grid="">{keys.map(k=>{
      const [,label,Glyph]=buttons.find(([id])=>id===k);
      return <button data-mini={k} key={k} aria-label={label} aria-pressed={first===k}
        data-quick-slot={k} data-source={drag?.key===k}
        className={drag?.to===k?'drop':''} {...bind(k,()=>swap(k))}><Glyph/></button>;
    })}</div>
    {pending?<div className="miniPicked"><strong>Заменить на «{buttons.find(t=>t[0]===pending)[1]}»</strong>
      <button onClick={()=>replace('')}>Отмена</button></div>:first?<div className="miniPicked"><strong>{buttons.find(t=>t[0]===first)[1]}</strong>
      <button disabled={keys.length===1} onClick={()=>apply(keys.filter(k=>k!==first))}>Убрать</button></div>:
      <p>Перетащите значок или коснитесь его, чтобы заменить или убрать.</p>}
    <div data-return-tools="" data-drop={drag?.to==='remove'}>
    <h3>{drag?.installed&&keys.length>1?'Убрать с панели':first?'Заменить на':'Доступные кнопки'}</h3>
    <div className="availableTools">{buttons.filter(([k])=>!keys.includes(k)).map(([k,label,Glyph])=>
      <button key={k} data-pick-mini={k} data-add-tool={k} data-pending-tool={pending===k?'':undefined}
        {...bind(k,()=>add(k))}><Glyph/>{label}{first?<Check/>:<Plus/>}</button>)}</div></div>
    <button className="resetTools" onClick={()=>{select('');replace('');set({keys:initial,brightness:false,media:false})}}>Сбросить свёрнутую панель</button>
  </div>;
}
