import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,MousePointer2,RefreshCw,Touchpad} from 'lucide-react';
import './pointer-settings.css';

const api=window.androidShell;
const sensitivity=['Максимальная','Высокая','Средняя','Низкая','Минимальная'];
const direction=['Вниз для прокрутки вниз','Вниз для прокрутки вверх'];
const primary=['Левая','Правая'];
const choices={
  swap:['Основная кнопка мыши',primary],
  reverse:['Направление прокрутки',direction],
  sensitivity:['Чувствительность касаний',sensitivity]
};
export function useInputDevices(tell){
  const [data,set]=useState(),[saving,mark]=useState('');
  const live=useRef(false),seq=useRef(0),busy=useRef(false);
  const read=useCallback(async()=>{
    if(busy.current||document.hidden)return;
    const id=++seq.current;
    const result=await api.pointerSettings('read').catch(()=>null);
    if(live.current&&id===seq.current)set(result?.data?{...result.data,languages:result.languages}:null);
  },[]);
  useEffect(()=>{
    live.current=true;read();
    window.addEventListener('focus',read);document.addEventListener('visibilitychange',read);
    return ()=>{live.current=false;window.removeEventListener('focus',read);document.removeEventListener('visibilitychange',read)};
  },[read]);
  const change=async(key,value)=>{
    if(busy.current||value===data?.[key])return;
    busy.current=true;mark(key);++seq.current;
    const result=await api.pointerSettings(key,value).catch(()=>null);
    busy.current=false;
    if(!live.current)return;
    mark('');
    if(result?.data)set({...result.data,languages:result.languages});else read();
    if(!result?.ok||result.data?.[key]!==value)tell('Windows не подтвердила изменение. Проверьте настройку ещё раз.');
  };
  return {data,saving,change,read};
}

// The thumb follows the finger locally. Commit once on release, never on a cancelled gesture.
export function Range({name,label,value,cap=20,min=1,change,disabled,legend,unit}){
  const [draft,preview]=useState(null),drag=useRef(null);
  const finish=()=>{
    const n=drag.current;drag.current=null;preview(null);
    if(n!==null&&n!==value)change(name,n);
  };
  const cancel=()=>{drag.current=null;preview(null)};
  const current=draft??value;
  return <label className="pointerRange" data-pointer={name}>
    <span>{label}<b>{unit?unit(current):current}</b></span>
    <input type="range" min={min} max={cap} value={current} aria-label={label} disabled={disabled}
      onPointerDown={e=>{if(e.isPrimary&&e.button===0){drag.current=value;e.currentTarget.setPointerCapture(e.pointerId)}}}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onPointerUp={finish} onBlur={cancel} onChange={e=>{
        const next=+e.target.value;
        if(drag.current===null)change(name,next);
        else{drag.current=next;preview(next)}
      }}/>
    <small><span>{legend?.[0]||(name==='lines'?'Меньше':'Медленно')}</span>{legend?.[1]||(name==='lines'?'Больше':'Быстро')}</small>
  </label>;
}
function Selector({id,value,select,disabled}){
  const [title,items]=choices[id];
  return <div data-pointer={id} className="prefLine">
    <button className="prefRow" disabled={disabled} onClick={()=>select(id)} aria-label={title}>
      <span>{title}<small>{items[value]}</small></span><ChevronRight size={18}/>
    </button></div>;
}
export function PointerSettings({back,question,ask,tell,system,scroll}){
  const {data,saving,change,read}=useInputDevices(tell);
  const panel=question?.pointer,choice=choices[panel];
  const lastLines=useRef(3),pos=useRef(0);
  useEffect(()=>{if(data?.lines>0&&data.lines<=100)lastLines.current=data.lines},[data?.lines]);
  React.useLayoutEffect(()=>{
    const host=scroll.current,heading=host?.querySelector('header');
    if(!heading)return;
    const update=()=>host.style.setProperty('--pointer-header',(heading.offsetHeight+4)+'px');
    const resize=new ResizeObserver(update);resize.observe(heading);update();
    return ()=>{resize.disconnect();host.style.removeProperty('--pointer-header')};
  },[panel,scroll]);
  React.useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=panel?0:pos.current},[panel]);
  const title=choice?.[0]||'Мышь и сенсорная панель';
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
    <strong>{title}</strong>{!choice&&<button aria-label="Обновить" disabled={!!saving} onClick={read}><RefreshCw size={19}/></button>}</header>;
  const more=(key,label,Icon)=><div key={key} className="prefLine"><button className="prefRow" data-open={key}
    onClick={()=>system(key)}><Icon size={19}/><span>{label}</span><ChevronRight size={18}/></button></div>;
  if(!data)return <div className="pointerPage">{header}<p role="status">{data===undefined?'Проверка устройств…':'Не удалось прочитать параметры устройств'}</p>
    {data===null&&<section>{more('mouse','Настройки мыши Windows',MousePointer2)}</section>}</div>;
  if(choice)return <div className="pointerPage">{header}<section role="radiogroup" aria-label={title}>
    {choice[1].map((label,n)=><div className="prefLine" key={n}>
      <button className="prefRow" role="radio" aria-checked={n===data[panel]} disabled={!!saving}
        onClick={()=>{change(panel,n);ask(null)}}>{label}{n===data[panel]&&<Check size={20}/>}</button>
    </div>)}</section></div>;
  const toggle=(key,label,hint,locked=false)=>data[key]!=null&&<div data-pointer={key} className="prefLine">
    <button className="prefRow" tabIndex={-1} disabled={!!saving||locked} onClick={()=>change(key,1-data[key])}>
      <span>{label}{hint&&<small>{hint}</small>}</span></button>
    <button role="switch" aria-label={label} aria-checked={!!data[key]} disabled={!!saving||locked}
      onClick={()=>change(key,1-data[key])}><i/></button></div>;
  const choose=(id,disabled=false)=>choices[id][1][data[id]]&&<Selector id={id} value={data[id]} disabled={disabled||!!saving}
    select={pointer=>{pos.current=scroll.current?.scrollTop||0;ask({pointer})}}/>;
  const range=(name,label,cap=20)=>data[name]>=1&&data[name]<=cap&&
    <Range {...{name,label,cap,change}} value={data[name]} disabled={!!saving}/>;
  const page=data.lines===-1;
  return <div className="pointerPage" aria-busy={!!saving}>
    {header}
    <h3>Мышь</h3>
    <section>
      {range('speed','Скорость указателя')}
      {toggle('precision','Повышенная точность указателя','Скорость указателя зависит от скорости движения мыши')}
      {choose('swap')}
    </section>
    {data.lines!=null&&<section>
      <div className="prefLine"><button className="prefRow" disabled={!!saving}
        onClick={()=>change('lines',page?lastLines.current:-1)}>Прокрутка по одному экрану</button>
        <button role="switch" data-paging aria-label="Прокрутка по одному экрану" aria-checked={page} disabled={!!saving}
          onClick={()=>change('lines',page?lastLines.current:-1)}><i/></button></div>
      {!page&&(data.lines===0?<button className="prefRow" onClick={()=>change('lines',lastLines.current)}>Включить прокрутку колёсиком</button>:
        range('lines','Строк за один шаг колёсика',100))}
    </section>}
    <section>{more('pointerStyle','Размер и цвет указателя',MousePointer2)}</section>
    {!!data.present&&<>
      <h3>Сенсорная панель</h3>
      {!data.active&&<p role="status">{data.padEnabled?'Сенсорная панель сейчас неактивна':'Сенсорная панель отключена в Windows'}</p>}
      <section>
        {toggle('keep','Оставлять включённой при подключении мыши')}
        {range('padSpeed','Скорость указателя на панели')}
        {choose('sensitivity')}
      </section>
      <h3>Касания</h3>
      <section>
        {toggle('tap','Касание одним пальцем','Нажатие основной кнопки')}
        {toggle('drag','Двойное касание и перетаскивание','После второго касания ведите пальцем по панели',!data.tap)}
        {toggle('twoTap','Касание двумя пальцами','Открытие контекстного меню')}
        {toggle('rightZone','Нажатие в правом нижнем углу','Действие правой кнопки мыши')}
      </section>
      <h3>Прокрутка и масштаб</h3>
      <section>
        {toggle('pan','Прокрутка двумя пальцами')}
        {choose('reverse',!data.pan)}
        {toggle('zoom','Масштабирование щипком')}
      </section>
    </>}
    <h3>Дополнительно</h3>
    <section>
      {!!(data.present||data.legacy)&&more('touchpad','Параметры сенсорной панели Windows',Touchpad)}
      {more('mouse','Параметры мыши Windows',MousePointer2)}
    </section>
  </div>;
}
