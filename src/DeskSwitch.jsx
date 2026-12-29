import React,{useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,House,Monitor,Cast,Scaling,Settings2,Mouse,Keyboard} from 'lucide-react';

export function MonitorPlus(){
  return <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" fill="none">
    <rect x="2" y="3" width="20" height="14" rx="2.5"/><path d="M12 7v6m-3-3h6m-3 7v4m-4 0h8"/>
  </svg>;
}
const all=[1,2,3,4];
export function savedDesks(){
  try{
    const ids=JSON.parse(localStorage.getItem('tablet.desks'));
    if(Array.isArray(ids))return all.filter(id=>ids.includes(id));
  }catch{}
  return [];
}
export function rememberDesk(id){
  if(all.includes(id))localStorage.setItem('tablet.lastDesk',String(id));
}
export function DexIcon(){
  return <svg viewBox="0 0 28 28" aria-hidden="true" width="26" height="26" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75">
    <rect x="1.8" y="4.1" width="24.4" height="16.9" rx="3"/>
    <path d="M9 24h10M14 21v3M5.4 9v7h1.7a3.5 3.5 0 0 0 0-7ZM16.3 15.6c-3 1.5-5.8-1.3-3.9-3.7 1.5-1.9 4.1-.9 4.1 1.3h-4.4M18.5 9l4.2 7m0-7-4.2 7" strokeWidth="1.4"/>
  </svg>;
}
const actionKey='tablet.dex.quickAction';
const actionTitle='Кнопка на быстрой панели';
const actions=['Переключение рабочего стола','Беспроводной DeX'];
function useDexAction(){
  const read=()=>localStorage.getItem(actionKey)==='wireless';
  const [wireless,set]=useState(read),[failed,error]=useState(false);
  useEffect(()=>{
    const sync=e=>{if(e.key==null||e.key===actionKey){set(read());error(false)}};
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  const choose=value=>{
    try{
      localStorage.setItem(actionKey,value?'wireless':'workspace');
      set(value);error(false);
    }catch{error(true)}
  };
  return {wireless,choose,failed};
}
function ActionChoices({action:{wireless,choose,failed}}){
  return <div className="dexChoices">
    <div className="radioRows" role="radiogroup" aria-label={actionTitle}>
      {actions.map((name,i)=><button key={name} role="radio" aria-checked={wireless===!!i} onClick={()=>choose(!!i)}>
        {i?<Cast/>:<DexIcon/>}<span><strong>{name}</strong></span>{wireless===!!i&&<Check/>}
      </button>)}
    </div>
    {failed&&<p role="alert">Не удалось сохранить выбор</p>}
    <p>Кнопка DeX переключает главный экран и рабочий стол или открывает список беспроводных дисплеев Windows (Win + K).</p>
  </div>;
}
export function DeskActionPage({action,back,inPanel,editor}){
  return <div className="radioPage deskSwitch">
    <header><button aria-label="Назад в DeX" onClick={back}><ChevronLeft/></button><strong>{actionTitle}</strong></header>
    <ActionChoices action={action}/>
    {!inPanel&&<>
      <p>Чтобы вывести кнопку DeX, добавьте её при редактировании панели.</p>
      <button className="radioToggle" onClick={editor}><Settings2/>Изменить набор кнопок</button>
    </>}
    <button className="doneRadio" onClick={back}>Готово</button>
  </div>;
}
function DesktopAction(){
  const action=useDexAction();
  return <div className="deskAction"><h3>DeX · {actionTitle}</h3><ActionChoices action={action}/></div>;
}
export function useDeskSwitch(api,enabled,notify){
  const action=useDexAction();
  const [active,set]=useState(null),[waiting,busy]=useState(false);
  const [auto,remember]=useState(null);
  const lock=useRef(false),session=useRef(null);
  const configure=async()=>{
    if(lock.current||auto==null)return;
    lock.current=true;busy(true);
    try{
      if(!await api.workspace('restore-set',!auto))throw Error();
      remember(!auto);
    }catch{notify('Не удалось сохранить настройку');}
    finally{lock.current=false;busy(false);}
  };
  useEffect(()=>{
    if(!enabled||!api?.workspace)return;
    let live=true,changed=false;
    const state=session.current={active:null};
    const update=id=>{
      if(live&&Number.isInteger(id)&&id>=0&&id<=4){state.active=id;set(id);}
    };
    const off=api.listen(message=>{
      if(Number.isInteger(message?.workspace)){changed=true;update(message.workspace);}
    });
    api.workspace('restore-status').then(value=>{
      if(live&&typeof value==='boolean')remember(value);
    }).catch(()=>{});
    state.ready=api.workspace('status').then(id=>{
      if(!changed)update(id);
    }).catch(()=>{});
    return ()=>{live=false;session.current=null;off?.()};
  },[api,enabled]);
  const ids=savedDesks(),next=all.find(n=>!ids.includes(n));
  const last=Number(localStorage.getItem('tablet.lastDesk'));
  const open=async id=>{
    if(lock.current)return;
    const state=session.current;
    lock.current=true;busy(true);
    try{
      if(!state)throw Error();
      if(state.active==null)await state.ready;
      if(state!==session.current)return;
      if(state.active==null)throw Error();
      if(id===undefined)id=state.active?0:ids.includes(last)?last:ids[0]||1;
      if(!await api.workspace('switch',id))throw Error();
      if(id){
        const stored=savedDesks();
        if(!stored.includes(id))localStorage.setItem('tablet.desks',JSON.stringify([...stored,id].sort()));
        rememberDesk(id);
      }
      state.active=id;set(id);
    }catch{notify('Не удалось переключить рабочий стол');}
    finally{lock.current=false;busy(false);}
  };
  return {active,ids,next,waiting,open,auto,configure,action};
}
const windowTips=[
  ['Перенести в DeX','Удерживайте полоску вверху полноэкранного приложения. Перетащите окно в правый верхний угол и отпустите, когда область DeX подсветится. Для отмены отпустите за её пределами.',40,4,16,13,'M24 6h10M30 11v4c0 9 12 10 17-1m-7 1 7-1 2 7'],
  ['На четверть экрана','Перетащите окно за заголовок в любой угол. Отпустите, когда появится подсветка.',4,4,25,15,'M40 27 21 12m0 9v-9h9'],
  ['На половину экрана','Удерживайте окно у левого или правого края до подсветки, затем отпустите.',4,4,25,32,'M43 20H15m8 8-8-8 8-8'],
  ['На весь экран','Потяните заголовок к середине верхнего края. Для возврата потяните полоску сверху вниз.',4,4,52,32,'M30 30V10m-8 8 8-8 8 8'],
  ['Свернуть к краю','Быстро смахните окно за заголовок вбок. Коснитесь ярлычка у края, чтобы вернуть окно.',48,11,9,18,'M13 20h29m-8-8 8 8-8 8'],
  ['Разделить экран','Удерживайте полоску всплывающего окна до появления миниатюры. Перенесите её к нужному краю и выберите второе приложение. Для отмены отпустите в центре.',4,4,25,32,'M43 20H15m8 8-8-8 8-8'],
  ['Поменять окна местами','В разделённом экране потяните окно за полоску сверху. Отпустите над подсвеченным соседним окном.',31,4,25,32,'M12 15h35m-6-6 6 6-6 6M48 26H13m6-6-6 6 6 6'],
  ['Вернуть размер','Потяните окно из угла или с половины экрана к центру.',15,10,30,20,'M9 7 32 22m-10 0h10V12']
];
function WindowGestures(){
  return <details className="deskTips" onToggle={e=>{
    const sheet=e.currentTarget;
    if(sheet.open)sheet.scrollIntoView({block:sheet.closest('.multiScroll')?'start':'nearest'});
  }}>
    <summary>Жесты окон DeX<ChevronRight size={20}/></summary>
    {windowTips.map(([title,hint,x,y,width,height,path])=><div key={title}>
      <svg viewBox="0 0 60 40" aria-hidden="true">
        <rect x="1" y="1" width="58" height="38" rx="6" fill="none" stroke="currentColor" strokeOpacity=".38" strokeWidth="1.5"/>
        <rect {...{x,y,width,height}} rx="3" fill="currentColor" fillOpacity=".24"/>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <span>{title}<small>{hint}</small></span>
    </div>)}
  </details>;
}
function DisplayLinks({settings}){
  return <>
    <button data-link="cast" onClick={()=>settings('secondDisplay')}><Cast/><span><strong>Беспроводное подключение</strong><small>Выбрать дисплей · Win + K</small></span><ChevronRight/></button>
    <button data-link="displays" onClick={()=>settings('displays')}><Settings2/><span><strong>Подключённые дисплеи</strong><small>Дублирование, расширение и разрешение</small></span><ChevronRight/></button>
    <button data-link="receive" onClick={()=>settings('project')}><Monitor/><span><strong>Второй экран</strong><small>Принимать изображение на этом ПК</small></span><ChevronRight/></button>
    <button data-link="zoom" onClick={()=>settings('zoom')}><Scaling/><span><strong>Масштаб экрана</strong><small>Размер текста и элементов интерфейса</small></span><ChevronRight/></button>
    <button data-link="mouse" onClick={()=>settings('mouse')}><Mouse/><span><strong>Мышь и сенсорная панель</strong><small>Указатель, прокрутка и жесты</small></span><ChevronRight/></button>
    <button data-link="typing" onClick={()=>settings('typing')}><Keyboard/><span><strong>Клавиатура</strong><small>Экранный ввод и сочетания клавиш</small></span><ChevronRight/></button>
  </>;
}
function useMultiOptions(){
  const [prefs,set]=useState(null),[failed,error]=useState(false),[waiting,busy]=useState(false);
  const apply=async(key='read',value)=>{
    if(waiting)return;
    busy(true);error(false);
    try{
      const next=await window.androidShell.multiWindow(key,key==='read'?undefined:value??!prefs[key]);
      if(!next)throw Error();
      set(next);
    }catch{error(true);}
    finally{busy(false);}
  };
  useEffect(()=>{apply()},[]);
  return {prefs,waiting,failed,apply};
}
const sizes=['Очень маленькая','Маленькая','Средняя','Большая','Очень большая'];
export function CornerPage({back,compact=false}){
  const {prefs,waiting,failed,apply}=useMultiOptions();
  const [draft,preview]=useState(null),drag=useRef(false);
  const level=draft??prefs?.cornerSize??3,on=!!prefs?.corner;
  const cancel=()=>{drag.current=false;preview(null)};
  const commit=n=>{
    cancel();
    if(n!==prefs?.cornerSize)apply('cornerSize',n);
  };
  const title='Всплывающее окно';
  const header=<header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>{title}</strong></header>;
  const content=<div className="cornerArea">
    <button className="radioToggle" aria-label="Свайп для всплывающего окна" role="switch"
      disabled={!prefs||waiting} aria-checked={on} onClick={()=>apply('corner')}>{on?'Включено':'Выключено'}<i/></button>
    <section className="cornerDemo" aria-hidden="true" data-enabled={on}>
      <svg viewBox="0 0 280 154" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="13" y="6" width="254" height="142" rx="12" strokeOpacity=".55"/>
        <rect x="21" y="14" width="238" height="126" rx="6" fill="currentColor" fillOpacity=".055" stroke="none"/>
        <rect x="88" y="47" width="104" height="73" rx="7" fill="currentColor" fillOpacity=".08" strokeOpacity=".45"/>
        <path d="M89 62h102M132 55h16" strokeLinecap="round" strokeOpacity=".5"/>
        {[0,1].map(i=><g key={i} transform={i?'translate(280 0) scale(-1 1)':undefined} strokeLinecap="round">
          <path className="cornerReach" d={'M16 20V17Q16 9 24 9h'+(9+level*8)} strokeWidth="6"/>
          <path className="cornerArrow" d="M31 21l40 40m-14 0h14V47" strokeWidth="3" strokeLinejoin="round"/>
        </g>)}
      </svg>
    </section>
    <p>Проведите от левого или правого верхнего угла по диагонали к центру экрана. Приложение откроется в небольшом окне.</p>
    <div className="backSense" data-enabled={on}>
      <h3>Область верхних углов</h3>
      <div className="sensitivityScale" style={{'--level':(level-1)*25+'%'}}>
        <span aria-hidden="true">{sizes.map((size,i)=><b key={size} data-filled={i<level}/>)}</span>
        <input type="range" aria-label="Область верхних углов" min="1" max="5" step="1" value={level}
          aria-valuetext={sizes[level-1]} disabled={!on||waiting}
          onPointerDown={e=>{drag.current=true;e.currentTarget.setPointerCapture(e.pointerId)}}
          onChange={e=>drag.current?preview(+e.target.value):commit(+e.target.value)}
          onPointerUp={e=>{if(drag.current)commit(+e.currentTarget.value)}}
          onPointerCancel={cancel} onLostPointerCapture={cancel}/>
      </div>
      <footer><span>Меньше</span><span>Больше</span></footer>
    </div>
    {failed&&<button className="cornerError" onClick={()=>apply()}>Не удалось применить настройку. Проверить снова</button>}
    {compact&&<button className="doneRadio" onClick={back}>Готово</button>}
  </div>;
  if(compact)return <div className="radioPage deskSwitch">{header}{content}</div>;
  return <section className="wLibrary glass multiSheet" role="dialog" aria-label={title}>{header}<div className="multiScroll">{content}</div></section>;
}
export function MultiWindowSettings({back,settings,corner}){
  const {prefs,waiting,failed,apply}=useMultiOptions();
  const title="Многооконный режим";
  const rows=[
    ['split','Разделение экрана','Проведите двумя пальцами вверх от нижнего края экрана или к центру от бокового края развёрнутого окна. Выберите второе приложение. Жест работает и при скрытой панели задач.'],
    ['corner','Всплывающее окно','Проведите из верхнего левого или правого угла по диагонали к центру экрана.'],
    ['header','Переход в DeX','Потяните вниз за полоску вверху по центру. Можно также удержать её и перетащить окно в область DeX в правом верхнем углу.'],
    ['headerMenu','Меню развёрнутого окна','Коснитесь верхней полоски, чтобы разделить экран, открыть окно поверх других или свернуть его.'],
    ['fullSplit','На весь экран при разделении','В режиме двух или трёх окон панель задач скрывается даже при закреплении. Коснитесь экрана или проведите снизу вверх, чтобы показать её поверх окон.']
  ];
  const controls=<>
    {rows.map(([key,name,note])=>key==='corner'?<div key={key} className="multiLine" data-active={!!prefs?.corner}>
      <button className="cornerDetail" onClick={corner} aria-label="Настроить область верхних углов">
        <span>{name}<small>{note}</small></span><ChevronRight size={18}/>
      </button>
      <button className="radioToggle multiPref" role="switch" aria-label={name} aria-checked={!!prefs?.corner}
        disabled={waiting||!prefs} onClick={()=>apply(key)}><i/></button>
    </div>:<button key={key} role="switch" aria-label={name} aria-checked={!!prefs?.[key]&&(key!=='headerMenu'||!!prefs?.header)}
      disabled={waiting||!prefs||(key==='headerMenu'&&!prefs.header)} className="radioToggle multiPref" onClick={()=>apply(key)}>
      <span>{name}<small>{note}</small></span><i/></button>)}
    <WindowGestures/>
    {failed&&<button className="radioToggle" onClick={()=>apply()}>Не удалось обновить настройки. Повторить</button>}
  </>;
  if(!back)return <><h3>{title}</h3>{controls}</>;
  return <section className="wLibrary glass multiSheet" role="dialog" aria-label={title}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>{title}</strong></header>
    <div className="homePrefs multiScroll">
      {controls}
      <div className="radioRows dexLinks"><DisplayLinks settings={settings}/></div>
      <DesktopAction/>
    </div>
  </section>;
}
export function DeskSwitch({state:{active,ids,next,waiting,open,auto,configure,action},back,settings,options,corner}){
  return <div className="radioPage deskSwitch">
    <header><button aria-label="Назад в панель" onClick={back}><ChevronLeft/></button><strong>DeX</strong></header>
    <button className="radioToggle" role="switch" aria-checked={!!active} disabled={waiting||active==null} onClick={()=>open()}>
      {active?'Включено':'Выключено'}<i/></button>
    <div className="radioRows dexOptions">
      <button aria-label={actionTitle} onClick={options}><DexIcon/><span><strong>{actionTitle}</strong><small>{actions[+action.wireless]}</small></span><ChevronRight/></button>
      <DisplayLinks settings={settings}/>
    </div>
    <h3>Рабочие столы</h3>
    <div className="radioRows">
      {[0,...ids].map(n=><button key={n} data-workspace={n} disabled={waiting} aria-current={active===n} onClick={()=>open(n)}>
        {n?<Monitor/>:<House/>}<span><strong>{n?'Рабочий стол '+n:'Главный экран'}</strong></span>{active===n&&<Check/>}
      </button>)}
      {next&&<button className="newWorkspace" disabled={waiting} onClick={()=>open(next)}><MonitorPlus/><span><strong>Новый рабочий стол</strong></span></button>}
    </div>
    <p>В «Недавних» перетащите значок над окном на нужный рабочий стол.</p>
    <button className="radioToggle deskRestore" role="switch" disabled={waiting||auto==null}
      aria-checked={!!auto} onClick={configure}>Открывать приложения снова<i/></button>
    <p>При входе на стол запускать доступные приложения прошлого сеанса. Уже открытые окна возвращаются всегда.</p>
    {window.androidShell?.multiWindow&&<MultiWindowSettings corner={corner}/>}
    <button className="doneRadio" onClick={back}>Готово</button>
  </div>;
}
