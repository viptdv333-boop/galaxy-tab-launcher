import React from 'react';
import {Check,ChevronLeft,Square,Scan} from 'lucide-react';
import './navigation.css';
import {suppressRelease} from './usePanelSwipe';

export const names={recent:'Недавние',back:'Назад',home:'Домой'};
export function keys(backFirst){return backFirst?['back','home','recent']:['recent','home','back']}
export function Glyph({name}){
  if(name==='home')return <Square size={18} rx={6} strokeWidth={1.8}/>;
  if(name==='back')return <ChevronLeft size={24} strokeWidth={1.6}/>;
  return <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M4 5h16M4 12h16M4 19h16"/></svg>;
}

// A preceding range drag can suppress Chromium's compatibility click.
// Act on a stationary primary touch once, leaving scrolling to the browser.
function NavToggle({active,toggle,children,...props}){
  const start=React.useRef(null);
  return <button role="switch" aria-checked={active} {...props}
    onPointerDown={e=>{
      start.current=e.isPrimary&&e.pointerType==='touch'&&!props.disabled?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
    }}
    onPointerCancel={()=>{start.current=null}}
    onPointerUp={e=>{
      const p=start.current;start.current=null;
      if(!p||p.id!==e.pointerId||props.disabled)return;
      suppressRelease();
      if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<12)toggle();
    }} onClick={toggle}>{children}<i/></button>;
}

function useSideNavigation(){
  const [state,set]=React.useState(null);
  const [sliding,preview]=React.useState(null);
  const drag=React.useRef(false);
  const sensitivity=sliding??state?.sensitivity;
  const save=n=>{
    drag.current=false;preview(null);
    if(n!==state.sensitivity)apply('sensitivity',n);
  };
  const [busy,saving]=React.useState(false);
  const [error,fail]=React.useState(false);
  const inFlight=React.useRef(false);
  async function apply(key='read',value){
    if(inFlight.current)return;
    inFlight.current=true;saving(true);
    try{
      const next=await window.androidShell.multiWindow(key,value);
      if(typeof next?.sideBack!=='boolean'||![1,2,3,4].includes(next.sensitivity))throw Error();
      set(next);fail(false);
    }catch{fail(true)}finally{inFlight.current=false;saving(false)}
  }
  React.useEffect(()=>{apply()},[]);
  return {state,busy,error,apply,save,sensitivity,drag,preview};
}
function SideNavigation({control}){
  const {state,busy,error,apply,save,sensitivity,drag,preview}=control;
  return <>
    {!state?.gestures&&<NavToggle data-side-back active={!!state?.sideBack} disabled={!state||busy}
      toggle={()=>apply('sideBack',!state.sideBack)}>Назад от края экрана</NavToggle>}
    <p>{state?.gestures?'В меню и развёрнутых приложениях проведите':'В развёрнутом приложении проведите'} одним пальцем от левого или правого края к центру. Чтобы отменить, верните палец к краю. Свайп по маркеру открывает Edge.</p>
    {(state?.sideBack||state?.gestures)&&<section className="backSense">
      <h3>Чувствительность жеста</h3>
      <div className="sensitivityScale" style={{'--level':(sensitivity-1)*100/3+'%'}}>
        <span aria-hidden="true">{[1,2,3,4].map(n=><b key={n} data-filled={n<=sensitivity}/>)}</span>
        <input type="range" aria-label="Чувствительность жеста" min="1" max="4" step="1"
          aria-valuetext={['Низкая','Средняя','Высокая','Очень высокая'][sensitivity-1]}
          disabled={busy} value={sensitivity} onPointerDown={e=>{drag.current=true;e.currentTarget.setPointerCapture(e.pointerId)}}
          onChange={e=>drag.current?preview(+e.target.value):save(+e.target.value)}
          onPointerUp={e=>save(+e.currentTarget.value)}
          onLostPointerCapture={()=>{drag.current=false;preview(null)}}
          onPointerCancel={()=>{drag.current=false;preview(null)}}/>
      </div>
      <footer><span>Низкая</span><span>Высокая</span></footer>
    </section>}
    {error&&<button className="multiPref" onClick={()=>apply()}>Не удалось обновить настройки. Повторить</button>}
  </>;
}
export function NavigationSettings({appearance:{prefs,change},back}){
  const {backFirst,navLeft,navSwipe,navCycle}=prefs;
  const control=useSideNavigation();
  const gestures=!!control.state?.gestures;
  const sequence=reverse=>keys(reverse).map(name=><Glyph name={name} key={name}/>);
  const row=(key,flag,label,body)=>(
    <button type="button" key={label} role="radio" aria-checked={prefs[key]===flag}
      aria-label={label} onClick={()=>change({[key]:flag})}>
      <span className="radioDot">{prefs[key]===flag&&<Check size={16} strokeWidth={3}/>}</span>{body}
    </button>
  );
  return <section className="wLibrary glass homePrefs navPrefs" role="dialog" aria-label="Панель навигации">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Панель навигации</strong></header>
    <div className="navExample" data-left={navLeft} aria-hidden="true">
      <div><b/><b/><b/><b/></div>
      <div><Scan size={19}/>{gestures?<i className="demoHandle"/>:sequence(backFirst)}</div>
    </div>
    <h3>Тип навигации</h3>
    <div role="radiogroup" aria-label="Тип навигации">
      {['Кнопки','Жесты'].map((label,index)=>
        <button key={label} type="button" role="radio" aria-checked={gestures===!!index} aria-label={label}
          disabled={!control.state||control.busy} onClick={()=>{if(gestures!==!!index)control.apply('gestures',!!index)}}>
          <span className="radioDot">{gestures===!!index&&<Check size={16} strokeWidth={3}/>}</span>{label}
        </button>)}
    </div>
    {gestures?<p>Проведите вверх от полоски, чтобы перейти домой. Чтобы открыть «Недавние», задержите палец до появления трёх полосок и отпустите. Коснитесь полоски, чтобы на время вернуть кнопки.</p>:<>
    <h3>Порядок кнопок</h3>
    <div role="radiogroup" aria-label="Порядок кнопок">
      {[false,true].map(flag=>row('backFirst',flag,keys(flag).map(name=>names[name]).join(', '),
        <span className="navOrder">{sequence(flag)}</span>))}
    </div>
    </>}
    <h3>{gestures?'Положение полоски':'Положение кнопок'}</h3>
    <div role="radiogroup" aria-label={gestures?'Положение полоски':'Положение кнопок'}>
      {row('navLeft',true,'Слева','Слева')}{row('navLeft',false,'Справа','Справа')}
    </div>
    {!gestures&&<><NavToggle active={navSwipe} toggle={()=>change({navSwipe:!navSwipe})}>Свайп вверх по кнопкам</NavToggle>
    <p>Проведите вверх от нужной кнопки для действий «Назад», «Домой» и «Недавние».</p></>}
    <NavToggle data-cycle active={navCycle} toggle={()=>change({navCycle:!navCycle})}>Переключение приложений</NavToggle>
    <p>Проведите вправо {gestures?'по полоске':'по кнопкам навигации'} или по нижнему краю при скрытой панели, чтобы перейти к предыдущему окну. Проведите влево, чтобы вернуться.</p>
    {!gestures&&<p>Дважды коснитесь «Недавние», чтобы вернуться к предыдущему окну.</p>}
    <h3>Жесты от нижнего края</h3>
    <p>Касание показывает скрытую панель. Свайп вверх открывает главный экран. Задержите палец после свайпа до появления трёх полосок и отпустите, чтобы открыть «Недавние».</p>
    {window.androidShell?.multiWindow&&<SideNavigation control={control}/>}
  </section>;
}
