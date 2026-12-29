import React,{useRef,useEffect,useState,useLayoutEffect} from 'react';
import {ChevronLeft,ChevronRight,Check,RefreshCw,ArrowUpRight} from 'lucide-react';
import './displays.css';
import {DisplayMap} from './DisplayMap';
import {ScreenZoom} from './ScreenZoom';

const api=window.androidShell;
const labels={size:'Разрешение экрана',rate:'Частота обновления',rotation:'Ориентация экрана',side:'Расположение'};
const orientation=['Альбомная','Книжная','Альбомная (перевёрнутая)','Книжная (перевёрнутая)'];
const sides=['Текущее','Слева','Справа','Сверху','Снизу'];
const rate=hz=>hz>1?hz+' Гц':'Автоматически';
const name=(screen,i)=>screen.label||(screen.builtin?'Встроенный экран':'Дисплей '+(i+1));
const message=error=>({
  restoreCheck:'Не удалось проверить возврат к исходным настройкам. Режим не изменён.',
  targets:'Для переключения нужны два активных экрана.',
  focus:'Вернитесь в окно настроек, чтобы изменить режим экрана.',
  topology:'Windows не удалось получить данные о подключённых экранах.',
  apply:'Не удалось включить выбранный режим экрана.',
  mode:'Драйвер не поддерживает такое сочетание параметров.',
  restore:'Не удалось вернуть режим. Проверьте параметры экрана Windows.',
  stale:'Состав экранов или режим изменился. Выберите параметры ещё раз.',
  unchanged:'Этот режим уже установлен.',expired:'Время подтверждения истекло.',
  save:'Windows не сохранила выбранный режим.',busy:'Дождитесь завершения переключения.'
}[error]||'Не удалось изменить режим экрана. Проверьте параметры Windows.');
const projection={mirror:'Дублировать',extend:'Расширить'};
function Projection({current,selected,choose}){
  return <section className="projection" role="radiogroup" aria-label="Режим двух экранов">
    {Object.entries(projection).map(([key,title])=>
      <button key={key} data-topology={key} className="projectionOption" role="radio" aria-checked={selected===key}
        aria-label={title} aria-current={current===key} onClick={()=>choose(key)}>
        <span aria-hidden="true"><i>1</i><i>{key==='mirror'?1:2}</i></span>
        {title}
      </button>)}
  </section>;
}
function Confirmation({trial,decide}){
  const dialog=useRef(),[seconds,setSeconds]=useState(15);
  useLayoutEffect(()=>{dialog.current.showModal()},[]);
  useEffect(()=>{
    const timer=setInterval(()=>setSeconds(Math.max(0,Math.ceil((trial.until-Date.now())/1000))),200);
    return ()=>clearInterval(timer);
  },[trial]);
  return <dialog ref={dialog} className="screenConfirm" aria-labelledby="keepMode" onCancel={e=>{e.preventDefault();decide(false)}}>
    <strong id="keepMode">{trial.scale?'Сохранить масштаб '+trial.scale+'%?':trial.topology?'Сохранить режим «'+projection[trial.topology]+'»?':'Сохранить параметры экрана?'}</strong>
    <p>Возврат к прежним настройкам через {seconds} с.</p>
    <div><button onClick={()=>decide(false)}>Вернуть</button><button disabled={!seconds} onClick={()=>decide(true)}>Сохранить</button></div>
  </dialog>;
}
export function Displays({back,displayBack,scroll,tell,system,rotationOnly=false,zoomOnly=false}){
  const [nested,setNested]=useState(false),zoom=zoomOnly||nested;
  const [list,update]=useState(null),[index,select]=useState(0),[draft,edit]=useState({}),[field,show]=useState('');
  const [trial,preview]=useState(null),[busy,disable]=useState(false);
  const dragCancel=useRef(null);
  const mounted=useRef(false),version=useRef(0),session=useRef(null),locked=useRef(false),selected=useRef(0);
  const [plan,project]=useState('');
  const initialRotation=useRef(rotationOnly);
  const choose=i=>{selected.current=i;select(i);edit({});show('');project('')};
  async function refresh(){
    if(locked.current||session.current)return;
    const n=++version.current;
    const result=await api.displays('read').catch(()=>null);
    if(!mounted.current||n!==version.current||locked.current)return;
    update(result?.items?.length?result:{error:true});
    const primary=result?.items?.findIndex(s=>s.primary);
    choose(initialRotation.current&&primary>=0?primary:result?.items?.[selected.current]?selected.current:0);
    if(initialRotation.current&&result?.items?.length){initialRotation.current=false;show('rotation')}
  }
  function finish(result){
    session.current=null;locked.current=false;
    if(!mounted.current)return;
    preview(null);disable(false);
    if(result?.error)tell(message(result.error));
    else tell(result?.kept?'Режим экрана сохранён':'Прежние параметры восстановлены');
    refresh();
  }
  async function apply(){
    if(locked.current||session.current)return;
    locked.current=true;disable(true);version.current++;
    const data=zoom?{tag:list.tag,scale:[index,s.scale.value,pct]}:plan?{tag:list.tag,topology:plan}:{tag:list.tag,values:[index,w,h,hz,rotation,side]};
    const result=await api.displays('preview',data).catch(()=>null);
    if(!mounted.current){if(result?.id)api.displays('cancel',result.id);return}
    if(!result?.id){
      locked.current=false;disable(false);tell(message(result?.error));
      if(result?.error==='stale'||result?.error==='unchanged')refresh();
      return;
    }
    session.current=result.id;preview({...result,topology:plan,scale:zoom?pct:null});locked.current=false;
  }
  async function decide(keep){
    if(!session.current||locked.current)return;
    locked.current=true;
    const id=session.current;
    const result=await api.displays(keep?'keep':'cancel',id).catch(()=>({error:'driver'}));
    if(session.current===id){
      if(result?.error==='focus'){locked.current=false;tell(message('focus'));return}
      finish(result);
    }
  }
  useEffect(()=>{
    mounted.current=true;refresh();
    let timer;
    const stop=api.listen(e=>{
      if(e?.displayEnd&&e.displayEnd===session.current)finish(e.result);
      if(e?.displaysChanged){clearTimeout(timer);timer=setTimeout(refresh,550)}
    });
    return ()=>{
      mounted.current=false;clearTimeout(timer);stop();
      if(session.current&&!locked.current)api.displays('cancel',session.current);
    };
  },[]);
  useLayoutEffect(()=>{
    displayBack.current=()=>{
      if(session.current){decide(false);return true}
      if(locked.current)return true;
      if(dragCancel.current?.())return true;
      if(nested){setNested(false);edit({});return true}
      if(field){show('');return true}
      return false;
    };
    return ()=>{displayBack.current=null};
  });
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[field,zoom]);
  const header=<header><button onClick={back} aria-label="Назад"><ChevronLeft/></button>{zoom?'Масштаб экрана':labels[field]||'Подключённые дисплеи'}
    {!field&&<button style={{marginLeft:'auto'}} aria-label="Обновить" disabled={busy} onClick={refresh}><RefreshCw size={19}/></button>}</header>;
  const more=<section><button className="prefRow" onClick={()=>system('display')}>Дополнительные параметры Windows<ArrowUpRight size={17}/></button></section>;
  const s=list?.items?.[index];
  if(!s)return <>{header}<p className="keyTip">{list?'Не удалось получить список дисплеев.':'Поиск дисплеев…'}</p>{list&&more}</>;
  const pct=draft.zoom??s.scale?.value;
  if(zoom)return <>{header}
    <fieldset className="screenBody screenZoom" disabled={busy}>
      {list.items.length>1&&<section>{list.items.map((screen,i)=>
        <button key={i} className="screenTitle" aria-pressed={index===i} onClick={()=>{if(index!==i)choose(i)}}>
          <span>{name(screen,i)}</span>{index===i&&<Check size={19}/>}</button>)}</section>}
      {s.scale?.options?.length>1?<ScreenZoom key={index} {...{s,pct,apply,busy,dragCancel}} change={zoom=>edit({zoom})}/>:
        <><p>Для этого дисплея выбор масштаба доступен только в параметрах Windows.</p>{more}</>}
    </fieldset>
    {trial&&<Confirmation trial={trial} decide={decide}/>}
  </>;
  const {w,h,hz,rotation,side=0}={...s,...draft};
  const swap=(rotation^s.rotation)&1;
  const size=(a,b)=>swap?b+' × '+a:a+' × '+b;
  const naturalPortrait=(s.w<s.h)!==!!(s.rotation&1);
  const rates=(a,b)=>s.modes.filter(([x,y])=>a===x&&b===y).map(t=>t[2]).sort((a,b)=>b-a);
  const dual=list.items.reduce((total,item)=>total+item.count,0)===2;
  const current=list.items.length===1?'mirror':'extend';
  const dirty=w!==s.w||h!==s.h||hz!==s.hz||rotation!==s.rotation||side!==0;
  const options={
    size:[...new Map(s.modes.map(([x,y])=>[size(x,y),[x,y]])).values()].sort(([a,b],[c,d])=>c*d-a*b)
      .map(([x,y])=>{const r=rates(x,y);return [size(x,y),x===w&&y===h,{w:x,h:y,hz:r.includes(hz)?hz:r.find(v=>v<=hz)??r[0]}]}),
    rate:rates(w,h).map(v=>[rate(v),v===hz,{hz:v}]),
    rotation:orientation.map((_,v)=>[orientation[(v+(naturalPortrait?1:0))%4],v===rotation,{rotation:v}]),
    side:sides.map((t,v)=>[t,side===v,{side:v}])
  };
  if(field)return <>{header}<section role="radiogroup" aria-label={labels[field]}>{options[field].map(([text,on,value],i)=>
    <div key={i} className="prefLine"><button className="prefRow screenOption" role="radio" aria-checked={on}
      onClick={()=>{edit({...draft,...value});show('')}}>{text}{on&&<Check size={20}/>}</button></div>)}</section></>;
  return <>{header}
    <fieldset className="screenBody" disabled={busy}>
      {dual&&<>
        <Projection current={current} selected={plan||current} choose={value=>project(value===current?'':value)}/>
        <p>{(plan||current)==='mirror'?'На обоих экранах будет одно и то же изображение.':'На каждом экране можно будет открыть свои окна.'}</p>
      </>}
      {plan?<section className="projectionInfo">
        <strong>Режим «{projection[plan]}»</strong>
        <p>После применения у вас будет 15 секунд на подтверждение. Без него вернётся прежний режим.</p>
        {dirty&&<p>Несохранённые изменения параметров экрана будут сброшены.</p>}
      </section>:<>
      <DisplayMap items={list.items} {...{index,dirty,draft,dragCancel,rate,name,sides}} choose={i=>{if(i!==index)choose(i)}}
        move={(i,side)=>{
          if(i!==index)choose(i);
          edit(i===index?{...draft,side}:{side});
        }}/>
      {s.count>1&&!dual&&<p>Экраны в группе показывают один рабочий стол. Режим изменится для всей группы.</p>}
      <section>{Object.keys(labels).filter(key=>key!=='side'||(!s.primary&&list.items.length===2)).map(key=>
        <div key={key} className="prefLine"><button className="prefRow" data-mode={key} onClick={()=>show(key)}>
          <span>{labels[key]}<small>{options[key].find(o=>o[1])?.[0]}</small></span><ChevronRight size={16}/></button></div>)}
        <div className="prefLine"><button className="prefRow" data-mode="zoom" disabled={dirty} onClick={()=>setNested(true)}>
          <span>Масштаб экрана<small>{dirty?'Примените или сбросьте изменения':s.scale?.value?s.scale.value+'%':'Параметры Windows'}</small></span><ChevronRight size={16}/></button></div>
      </section>
      {more}
      </>}
      {(dirty||plan)&&<div className="screenActions"><button onClick={()=>plan?project(''):edit({})}>{plan?'Отмена':'Сбросить'}</button><button data-mode="apply" onClick={apply}>{busy?'Проверка…':'Применить'}</button></div>}
    </fieldset>
    {trial&&<Confirmation trial={trial} decide={decide}/>}
  </>;
}
