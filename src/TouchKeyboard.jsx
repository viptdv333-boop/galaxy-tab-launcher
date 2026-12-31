import {liftDelay} from './touchTiming.mjs';
import {languages} from './locale.mjs';
import React,{useState,useRef,useEffect,useLayoutEffect} from 'react';
import {Delete,ArrowBigUp,CornerDownLeft,Globe,Keyboard,Columns2,PanelBottom,PanelsTopLeft,
 ChevronDown,ChevronUp,ChevronLeft,ChevronRight,Check,Smile,Minus,Plus,GripHorizontal,Settings,ArrowUpDown,TextCursorInput,Copy,Scissors,ClipboardPaste,ClipboardList,Trash2,TextSelect,ArrowLeftToLine,ArrowRightToLine,Move,MoveHorizontal} from 'lucide-react';
import './keyboard.css';

const api=window.androidShell;
const desktop=['#desktop','#preview',''].includes(location.hash);
const fields='input:not([type]),input:is([type=text],[type=password],[type=search],[type=email],[type=url],[type=tel])';
const initial={mode:'standard',lang:'ru',size:1,numbers:true};
const Typing=React.createContext(initial);
const delay=prefs=>prefs.hold||liftDelay();
const layouts=[
  ['standard','Обычная',PanelBottom],['split','Разделённая',Columns2],['floating','Плавающая',PanelsTopLeft]
];
const alphabet={
  ru:['йцукенгшщзхъ','фывапролджэ','ячсмитьбю'],
  en:['qwertyuiop','asdfghjkl','zxcvbnm'],
  fr:['azertyuiop','qsdfghjklm','wxcvbn'],
  de:['qwertzuiopü','asdfghjklöä','yxcvbnmß'],
  it:['qwertyuiop','asdfghjkl','zxcvbnm'],
  es:['qwertyuiop','asdfghjklñ','zxcvbnm'],
  tr:['qwertyuıopğü','asdfghjklşi','zxcvbnmöç'],
  mn:['фцужэнгшүзкъ','йыбөахролдп','ячёсмитьвю'],
  sym:['!@#$%^&*()','-+="/:;?~',"_'[]{}<>"],
  alt:['₽€£¥©™°•÷×','\\|~`^«»№','—…+=:;?!'],
  emoji:['🙂😊😁😂🥰😍😎🤔🙃','👍👋👏💪🙏🔥🎉❤💙','😢🙈⭐✅🌷🙌😄']
};
const bound=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const editable=el=>el instanceof HTMLInputElement&&el.matches(fields)&&!el.disabled&&!el.readOnly;
let hide=null;
export function dismissKeys(){
  if(!hide)return false;
  hide();return true;
}
function edit(input,text){
  if(input.external)return api.externalKeys('key',text||'back');
  if(!editable(input)||document.activeElement!==input||!input.isConnected)return;
  let start=input.selectionStart,end=input.selectionEnd;
  if(start==null)return;
  if(!text&&start===end){
    if(!start)return;
    start=boundary(input,start,-1);
  }
  if(text&&input.maxLength>=0&&input.value.length-(end-start)+text.length>input.maxLength)return;
  const operation={inputType:text?'insertText':'deleteContentBackward',data:text||null,bubbles:true};
  if(!input.dispatchEvent(new InputEvent('beforeinput',{...operation,cancelable:true})))return;
  if(input!==document.activeElement||!editable(input))return;
  // Chromium's edit transaction participates in the field's own undo stack.
  if(input.selectionStart!==start)input.setSelectionRange(start,end);
  if(!document.execCommand(text?'insertText':'delete',false,text||null)){
    input.setRangeText(text,start,end,'end');
    input.dispatchEvent(new InputEvent('input',operation));
  }
  if(input.selectionEnd===input.value.length)input.scrollLeft=input.scrollWidth;
}
const graphemes=new Intl.Segmenter(undefined,{granularity:'grapheme'});
function boundary(input,pos,dir){
  if(dir<0&&pos<=0)return 0;
  if(dir>0&&pos>=input.value.length)return input.value.length;
  const p=graphemes.segment(input.value).containing(pos+(dir<0?-1:0));
  return p.index+(dir>0?p.segment.length:0);
}
function moveCaret(input,way,select=false){
  if(input.external)return api.externalKeys('key',(select?'select-':'')+way);
  if(input!==document.activeElement||!editable(input)||input.selectionStart==null)return;
  const {selectionStart:start,selectionEnd:end,selectionDirection:direction}=input;
  const anchor=direction==='backward'?end:start;
  const pos=direction==='backward'?start:end;
  let next;
  if(way==='home'||way==='up')next=0;
  else if(way==='end'||way==='down')next=input.value.length;
  else if(!select&&start!==end)next=way==='left'?start:end;
  else next=boundary(input,pos,way==='left'?-1:1);
  if(select)input.setSelectionRange(Math.min(anchor,next),Math.max(anchor,next),next<anchor?'backward':'forward');
  else input.setSelectionRange(next,next);
  if(next===0)input.scrollLeft=0;
  else if(next===input.value.length)input.scrollLeft=input.scrollWidth;
}
function cursor(input,dir){return moveCaret(input,dir<0?'left':'right')}

const alternatives={
  е:'ё',ь:'ъ',и:'й',а:'@',с:'©',р:'₽',д:':',ж:';',б:',',ю:'.',ф:'%',х:'[',ъ:']',
  a:'á',e:'é',i:'í',o:'ö',u:'ü',n:'ñ',c:'ç',s:'š',y:'ý',l:'£',
  '1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')'
};
// First item keeps the existing release-in-place character. The remaining
// marks are chosen by sliding over the strip without lifting the finger.
const variants={
  a:'áàâäãåæ',e:'éèêëē',i:'íìîï',o:'öóòôõøœ',u:'üúùû',n:'ñń',c:'çćč',s:'šś',y:'ýÿ',
  '.':'?!…:;@',',':'–—«»()'
};
function symbolStrip(button,items){
  const area=button.closest('.tabKeys').getBoundingClientRect(),key=button.getBoundingClientRect();
  const cell=Math.min(45,Math.floor((area.width-16)/items.length));
  const width=cell*items.length;
  const center=key.left+key.width/2;
  const left=bound(center-cell*(Math.floor(items.length/2)+.5),area.left+8,area.right-width-8);
  const start=bound(Math.floor((center-left)/cell),0,items.length-1);
  const order=[...items.slice(1,start+1).reverse(),items[0],...items.slice(start+1)];
  return {order,left:left-key.left,width,origin:start,selected:start,key};
}
const contacts=new WeakMap();
function useTypingGestures(input,secret,menu,prefs){
  const fingers=useRef(new Map());
  useLayoutEffect(()=>{fingers.current.clear()},[input,menu]);
  const points=fingers.current;
  function cancelKeys(){
    for(const p of points.values()){
      p.swiping=true;
      contacts.get(p.key)?.cancel();
    }
  }
  function move(e){
    const p=points.get(e.pointerId);
    if(!p)return;
    p.dx=e.clientX-p.x;p.dy=e.clientY-p.y;
    if(points.size===2&&!p.swiping&&Math.hypot(p.dx,p.dy)>12)cancelKeys();
    if(points.size!==1||!p.track||p.invalid||p.swiping)return;
    // Do not turn a held alternative or a two-finger undo into a caret drag.
    if(!p.axis){
      if(p.key.hasAttribute('data-alt-open')){p.track=false;return}
      if(Math.max(Math.abs(p.dx),Math.abs(p.dy))<21)return;
      if(Math.abs(p.dx)>Math.abs(p.dy)*1.25)p.axis='x';
      else if(input.external&&Math.abs(p.dy)>Math.abs(p.dx)*1.3)p.axis='y';
      else{p.track=false;contacts.get(p.key)?.cancel();return}
      contacts.get(p.key)?.cancel();
      p.last=0;
    }
    const vertical=p.axis==='y',step=vertical?26:16;
    const steps=Math.trunc(((vertical?p.dy:p.dx)-p.last)/step);
    if(!steps)return;
    p.last+=steps*step;
    const direction=vertical?(steps<0?'up':'down'):(steps<0?'left':'right');
    for(let i=0;i<Math.min(12,Math.abs(steps));i++)moveCaret(input,direction);
  }
  function end(e){
    const p=points.get(e.pointerId);
    if(!p)return;
    move(e);
    if(points.size===2&&p.swiping&&!secret){
      const pair=[...points.values()];
      const direction=Math.sign(p.dx);
      if(pair.every(f=>!f.invalid&&f.dx*direction>=44&&Math.abs(f.dy)<Math.abs(f.dx)*.7)){
        const op=direction<0?'undo':'redo';
        if(input.external)api.externalKeys('key',op);
        else if(input===document.activeElement&&editable(input))document.execCommand(op);
      }
    }
    points.delete(e.pointerId);
    for(const f of points.values())f.invalid=true;
  }
  function abort(e){
    if(!points.has(e.pointerId))return;
    cancelKeys();points.delete(e.pointerId);
    for(const f of points.values())f.invalid=true;
  }
  return {
    onPointerDown:e=>{
      if(e.pointerType!=='touch')return;
      const key=e.target.closest('button')||e.currentTarget;
      if(key===e.currentTarget)key.setPointerCapture(e.pointerId);
      const track=prefs.swipeCursor&&!secret&&key.matches('button[data-letter]');
      points.set(e.pointerId,{key,track,x:e.clientX,y:e.clientY,dx:0,dy:0,time:e.timeStamp});
      if(points.size<2)return;
      for(const p of points.values()){
        contacts.get(p.key)?.pause();
        if(points.size>2||p.axis||e.timeStamp-p.time>290)p.invalid=true;
      }
      if(points.size>2)cancelKeys();
    },
    onPointerMoveCapture:move,onPointerUpCapture:end,
    onPointerCancelCapture:abort,onLostPointerCaptureCapture:abort
  };
}

// Pointer capture lets a finger slide away to cancel. Prevent focus moving to
// key buttons, which would commit a folder rename on the first character.
function Key({children,run,alternate,variants:choices,repeat,label,active,className='',...props}){
  const [strip,show]=useState(null);
  const prefs=React.useContext(Typing);
  const erase=repeat&&label==='Удалить символ';
  const timer=useRef(0),state=useRef(null);
  const stop=()=>{
    clearTimeout(timer.current);
    if(state.current?.strip)show(null);
    const b=state.current?.button;
    if(b){contacts.delete(b);b.removeAttribute('data-alt-open');b.removeAttribute('data-preview')}
    state.current=null;
  };
  function slide(e,s){
    const tray=s.button.querySelector('.keyStrip');
    if(!tray)return;
    const {order,origin,key}=s.strip;
    const box=tray.getBoundingClientRect();
    const {clientX:x,clientY:y}=e;
    const source=y>=key.top&&y<=key.bottom+8&&x>=key.left-5&&x<=key.right+5;
    const within=y>=box.top-12&&y<=key.bottom+8&&x>=box.left-5&&x<=box.right+5;
    const next=source?origin:within?bound(Math.floor((x-box.left)*order.length/box.width),0,order.length-1):-1;
    if(next===s.strip.selected)return;
    s.alt=order[next];
    s.strip={...s.strip,selected:next};
    show(s.strip);
  }
  useEffect(()=>stop,[]);
  return <button type="button" data-symbol={alternate} aria-label={label??(alternate?children:undefined)} aria-pressed={active} tabIndex={-1} className={className}
    onPointerDown={e=>{
      if(e.button!==0)return;e.preventDefault();stop();
      const b=e.currentTarget;b.setPointerCapture(e.pointerId);
      const s=state.current={id:e.pointerId,repeated:false,button:b};
      if(prefs.preview&&b.hasAttribute('data-letter'))b.dataset.preview=children;
      contacts.set(b,{cancel:stop,pause:()=>clearTimeout(timer.current)});
      if(alternate)timer.current=setTimeout(()=>{
        if(state.current!==s)return;
        s.alt=alternate;b.dataset.altOpen=alternate;
        if(choices){
          s.strip=symbolStrip(b,Array.from(choices));
          show(s.strip);
        }
      },delay(prefs));
      if(repeat)timer.current=setTimeout(function tick(){
        if(!state.current)return;s.repeated=true;run();timer.current=setTimeout(tick,erase?(prefs.erase||68):68);
      },420);
    }}
    onPointerMove={e=>{
      if(state.current?.id!==e.pointerId)return;
      if(state.current.strip){slide(e,state.current);return}
      const b=e.currentTarget.getBoundingClientRect();
      if(e.clientX<b.left-10||e.clientX>b.right+10||e.clientY<b.top-10||e.clientY>b.bottom+10)stop();
    }}
    onPointerUp={e=>{
      const s=state.current;if(s?.id!==e.pointerId)return;
      if(s.strip)slide(e,s);
      stop();if(!s.repeated&&(!s.strip||s.alt))run(s.alt);
    }}
    onPointerCancel={stop} onLostPointerCapture={stop}
    onClick={e=>{if(!e.detail)run()}} {...props}>{children}
      {strip&&<span className="keyStrip" aria-hidden="true" style={{left:strip.left,width:strip.width}}>
        {strip.order.map((mark,i)=><span key={mark} className={strip.selected===i?'chosen':''}>{mark}</span>)}
      </span>}
    </button>;
}

function Editor({input,finish}){
  const [select,mark]=useState(false);
  const finger=useRef(null);
  const move=way=>moveCaret(input,way,select);
  const action=name=>{
    if(input.external)api.externalKeys('key',name);
    else if(input===document.activeElement&&editable(input)&&input.type!=='password'){
      if(name==='all')input.select();
      else if(name==='back')edit(input,'');
      else if(name==='paste'||input.selectionStart!==input.selectionEnd)api.fieldEdit(name);
    }
    mark(false);
  };
  const arrow=(way,name,Icon)=><Key label={name} className={'edit-'+way} repeat run={()=>move(way)}><Icon/></Key>;
  const command=(key,label,Icon)=><Key label={label} run={()=>action(key)}><Icon/><span>{label}</span></Key>;
  const reset=e=>{if(finger.current?.id===e.pointerId)finger.current=null};
  return <div className="keysEditor" role="group" aria-label="Редактирование текста">
    <div className="editCommands">
      {command('all','Выделить всё',TextSelect)}
      {command('cut','Вырезать',Scissors)}
      {command('copy','Копировать',Copy)}
      {command('paste','Вставить',ClipboardPaste)}
    </div>
    <div className="editMove">
      <div role="group" className="editPad" aria-label="Сенсорная площадка"
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
          finger.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        }}
        onPointerMove={e=>{
          const f=finger.current;
          if(!f||f.id!==e.pointerId)return;
          const dx=e.clientX-f.x,dy=e.clientY-f.y;
          const vertical=input.external&&Math.abs(dy)>Math.abs(dx)*1.3;
          const d=vertical?dy:dx,step=vertical?24:14;
          if(Math.abs(d)<step)return;
          const n=Math.trunc(d/step);
          if(vertical){f.y+=n*step;f.x=e.clientX}else{f.x+=n*step;f.y=e.clientY}
          for(let i=0;i<Math.min(10,Math.abs(n));i++)move(vertical?(n<0?'up':'down'):(n<0?'left':'right'));
        }}
        onPointerUp={reset} onPointerCancel={reset} onLostPointerCapture={reset}>
        {input.external?<Move/>:<MoveHorizontal/>}<span>{select?'Выделение':'Курсор'}</span>
      </div>
      <div className="editArrows">
        {arrow('left','Влево',ChevronLeft)}{arrow('right','Вправо',ChevronRight)}
        {arrow('up','Вверх',ChevronUp)}{arrow('down','Вниз',ChevronDown)}
        <Key className="editSelect" label="Выделять" active={select} run={()=>mark(s=>!s)}>Выделять</Key>
      </div>
    </div>
    <div className="editBottom">
      <Key label="Вернуться к клавиатуре" run={finish}><Keyboard/></Key>
      {arrow('home','В начало текста',ArrowLeftToLine)}
      {arrow('end','В конец текста',ArrowRightToLine)}
      <Key label="Удалить символ" repeat run={()=>action('back')}><Delete/></Key>
    </div>
  </div>;
}

function Space({input,lang,flip}){
  const prefs=React.useContext(Typing);
  const current=useRef(null);
  const [moving,move]=useState(false);
  const cancel=()=>{clearTimeout(current.current?.timer);current.current=null;move(false)};
  useEffect(()=>()=>clearTimeout(current.current?.timer),[]);
  return <button type="button" className="keysSpace" tabIndex={-1} aria-label="Пробел"
    onPointerDown={e=>{
      if(e.button!==0)return;
      e.preventDefault();cancel();e.currentTarget.setPointerCapture(e.pointerId);
      const s=current.current={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX};
      contacts.set(e.currentTarget,{cancel,pause:()=>clearTimeout(s.timer)});
      if(prefs.spaceCursor!==false)s.timer=setTimeout(()=>{s.cursor=true;move(true)},delay(prefs));
    }}
    onPointerMove={e=>{
      const s=current.current;if(s?.id!==e.pointerId)return;
      if(s.cursor){
        const steps=Math.trunc((e.clientX-s.last)/12);
        for(let i=0;i<Math.abs(steps);i++)cursor(input,Math.sign(steps));
        s.last+=steps*12;
      }else if(Math.abs(e.clientX-s.x)>12)clearTimeout(s.timer);
    }}
    onPointerUp={e=>{
      const s=current.current;if(s?.id!==e.pointerId)return;
      cancel();
      if(s.cursor||Math.abs(e.clientY-s.y)>38)return;
      if(Math.abs(e.clientX-s.x)>30)flip();else edit(input,' ');
    }} onPointerCancel={cancel} onLostPointerCapture={cancel} onClick={e=>{if(!e.detail)edit(input,' ')}}>
    <ChevronLeft/>{moving?'Курсор':languages.find(([id])=>id===lang)?.[1]||lang}<ChevronRight/>
  </button>;
}

export function useAutoKeys(){
  const [auto,setAuto]=useState(null);
  useEffect(()=>{
    let live=true,updated=false;
    const unsubscribe=api?.listen?.(data=>{
      if(typeof data?.keyAuto==='boolean'){updated=true;setAuto(data.keyAuto)}
    });
    api?.keyLayout?.().then(data=>{
      if(live&&!updated&&typeof data?.auto==='boolean')setAuto(data.auto);
    }).catch(()=>{});
    return ()=>{live=false;unsubscribe?.()};
  },[]);
  return [auto,setAuto];
}

export function KeyboardSettings({back,tell}){
  const [prefs,set]=useState(null);
  useEffect(()=>{
    let live=true;
    const refresh=()=>api.keyLayout().then(data=>{if(live)set(data)}).catch(()=>{if(live)tell('Не удалось прочитать настройки клавиатуры')});
    const off=api?.listen?.(data=>{if(typeof data?.keyAuto==='boolean')set(p=>p&&({...p,auto:data.keyAuto}))});
    refresh();window.addEventListener('focus',refresh);
    return ()=>{live=false;off?.();window.removeEventListener('focus',refresh)};
  },[]);
  async function openWindowsKeyboard(){
    try{if(await api.systemKeyboard())return}catch{}
    tell('Не удалось открыть клавиатуру Windows');
  }
  async function change(name,value){
    const saved=await api.keyLayout(name,value).catch(()=>null);
    if(saved)set(saved);else tell('Не удалось сохранить настройки клавиатуры');
  }
  function toggle(name,title){
    return <div className="prefLine">
      <button className="prefRow" onClick={()=>change(name,!prefs[name])}>{title}</button>
      <button role="switch" aria-label={title} aria-checked={prefs[name]} onClick={()=>change(name,!prefs[name])}><i/></button>
    </div>;
  }
  function group(name,title,values){
    return <section className="keyGroup" aria-label={title}>
      <strong>{title}</strong>
      <div>{values.map(([id,label,Icon])=><button key={id} aria-pressed={prefs[name]===id} onClick={()=>change(name,id)}>
        {Icon&&<Icon size={24}/>}{label}</button>)}</div>
    </section>;
  }
  return <>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Экранная клавиатура</header>
    {prefs&&<>
      {group('mode','Режим',layouts)}
      {group('lang','Язык ввода',languages.filter(([id])=>id!=='zh'))}
      <section className="keyGroup"><strong>Клавиатура Windows</strong><div><button onClick={openWindowsKeyboard}>{'简体中文 / Windows IME'}</button></div></section>
      {group('size','Размер клавиш',[[0,'Мелкие'],[1,'Средние'],[2,'Крупные']])}
      <section>
        {toggle('auto','Показывать при касании в приложениях')}
        {toggle('numbers','Ряд цифр')}
        {toggle('alternates','Дополнительные символы')}
        {toggle('preview','Показывать нажатую клавишу')}
      </section>
      <section>
        {toggle('swipeCursor','Двигать курсор свайпом по клавишам')}
        {toggle('spaceCursor','Управлять курсором при удержании пробела')}
      </section>
      {group('hold','Длительность удержания',[[0,'Системная'],[250,'250 мс'],[450,'450 мс'],[700,'700 мс']])}
      {group('erase','Скорость удаления',[[135,'Медленно'],[68,'Обычно'],[40,'Быстро']])}
      <p className="keyTip">Проведите по пробелу, чтобы сменить язык. {prefs.spaceCursor&&'Удерживайте пробел и двигайте палец, чтобы переместить курсор. '}{prefs.alternates&&'Удерживайте «е» для «ё». '}Проведите двумя пальцами влево для отмены ввода, вправо для повтора. Для переноса строки в чате нажмите Shift, затем Enter.</p>
    </>}
  </>;
}

export function AppKeyboard(){
  const [model,show]=useState(null);
  useEffect(()=>{
    let live=true;
    api.externalKeys('init').then(data=>{
      if(!live||!data)return;
      document.documentElement.dataset.theme=data.theme;
      document.documentElement.classList.add('windowKeys');
      show({...data,external:true});
    });
    return ()=>{live=false;};
  },[]);
  return model&&<Board input={model} done={()=>api.externalKeys('close')}/>;
}

function Board({input,done}){
  const external=input.external;
  const [above,raise]=useState(false);
  const secret=input.type==='password'||input.autocomplete==='new-password';
  const [prefs,set]=useState(input.prefs||initial),[extra,layout]=useState(''),[shift,upper]=useState(0);
  const [menu,options]=useState(false),[point,place]=useState(null);
  const [clips,setClips]=useState([]);
  const [word,setWord]=useState(''),[suggestions,setSuggestions]=useState([]);
  const spellingVersion=useRef(0);
  useEffect(()=>{
    const version=++spellingVersion.current;
    setSuggestions([]);
    // External fields may be password controls. Their contents are not read.
    if(secret||external||word.length<2)return;
    const timer=setTimeout(async()=>{
      const result=external?await api.externalKeys('spelling',{word,lang:prefs.lang}):await api.spelling(word,prefs.lang);
      if(version===spellingVersion.current)setSuggestions(result?.words||[]);
    },250);
    return ()=>{clearTimeout(timer);spellingVersion.current++};
  },[word,prefs.lang,secret,external]);
  function typeLetter(value){
    edit(input,value);
    const letters=/^[\p{L}]$/u;
    if(!secret&&!external)setWord(w=>letters.test(value)?(w+value).slice(-32):'');
  }
  async function complete(value){
    if(!word||!value)return;
    if(!external){
      if(document.activeElement!==input||input.selectionStart!==input.selectionEnd||
         input.value.slice(0,input.selectionStart).slice(-word.length)!==word){setWord('');return}
    }
    for(let i=0;i<word.length;i++){
      if(external)await api.externalKeys('key','back');else edit(input,'');
    }
    if(external)for(const c of value+' ')await api.externalKeys('key',c);
    else edit(input,value+' ');
    setWord('');
  }
  async function history(action,id){
    const result=external?await api.externalKeys('clipboard-history',{action,id}):await api.clipboardHistory(action,id);
    if(Array.isArray(result))setClips(result);
    return Array.isArray(result);
  }
  async function pasteClip(id){
    if(!await history('copy',id))return;
    if(external)await api.externalKeys('key','paste');
    else await api.fieldEdit('paste');
    options(false);
  }
  const gestures=useTypingGestures(input,secret,menu,prefs);
  const [bounds,resize]=useState(()=>[innerWidth,innerHeight]);
  const [width,height]=external?[input.width,input.height]:bounds;
  const drag=useRef(),lastShift=useRef(0),edited=useRef(false);
  useEffect(()=>{
    let live=true;
    if(external)return;
    api?.keyLayout?.().then(data=>{if(live&&data&&!edited.current)set(data)}).catch(()=>{});
    const change=()=>resize([innerWidth,innerHeight]);
    window.addEventListener('resize',change);
    return ()=>{live=false;window.removeEventListener('resize',change)};
  },[]);
  function change(name,value){
    edited.current=true;set(p=>({...p,[name]:value}));
    api?.keyLayout?.(name,value).catch(()=>{});
  }
  const lang=secret?'en':prefs.lang;
  const toggle=()=>{if(!secret)change('lang',lang==='ru'?'en':'ru');upper(0);layout('')};
  const symbol=extra==='sym'||extra==='alt';
  const wide=width>=690;
  const floating=prefs.mode==='floating'&&width>=495&&height>=380;
  const split=prefs.mode==='split'&&wide;
  const gap=desktop?Math.round(bound(height*.042+8,40,60)):0;
  const kbWidth=floating?Math.min(width-16,486+34*prefs.size):width;
  const numbers=prefs.numbers||symbol;
  const rows=numbers?5:4;
  const maxH=Math.max(134,height-gap-(height<400?88:152));
  const h=Math.min(maxH,Math.round(bound(height*.068,42,59)+5*(prefs.size-1))*rows+(floating?62:53));
  const room=height-gap-h;
  const left=bound(point?.x??width-kbWidth-12,0,width-kbWidth);
  // Do not jump to the top when a low edit field gains focus. Only the
  // explicit position key may move the docked keyboard above the app.
  const atTop=external&&above&&!floating;
  const top=bound(point?.y??room-8,0,room);
  const boardStyle={height:h,width:kbWidth,bottom:gap,...(floating?{left,top,bottom:'auto'}:{}),'--keyRows':rows};
  useLayoutEffect(()=>{
    if(!external)return;
    api.externalKeys('bounds',[floating?left:0,floating?top:atTop?0:room,kbWidth,h]);
  },[external,atTop,floating,left,top,room,kbWidth,h]);
  useLayoutEffect(()=>{
    if(external)return;
    const root=document.documentElement;
    root.dataset.touchKeys='fixed';
    root.style.setProperty('--keyH',h+'px');
    const host=input.closest('.quickSub,.organize,.prefScroll,.inbox,.widgetLibrary,.edgePanel');
    {
      const b=input.getBoundingClientRect();
      if(host&&(b.bottom>room-5||b.top<40))input.scrollIntoView({block:'center',behavior:'instant'});
      const pos=input.getBoundingClientRect();
      if(pos.bottom>room-4){
        const container=input.closest('.quickSub,.inbox,.organize,.edgePanel,.shotUI,.prefApp,.screen,.shadeBody');
        if(container)container.style.setProperty('translate','0 -'+Math.round(Math.min(pos.top, pos.bottom-room+10))+'px');
        return ()=>{if(container)container.style.removeProperty('translate');delete root.dataset.touchKeys;root.style.removeProperty('--keyH')};
      }
    }
    return ()=>{delete root.dataset.touchKeys;root.style.removeProperty('--keyH')};
  },[floating,h,room,width,input,kbWidth]);
  const letters=alphabet[extra||lang],back=()=>edit(input,'');
  function punctuation(sign){
    const marks=!secret&&prefs.alternates!==false?variants[sign]:undefined;
    return <Key alternate={marks?.[0]} variants={marks} run={held=>edit(input,held||sign)}>{sign}</Key>
  }
  const toggleShift=()=>{
    if(symbol){layout(extra==='sym'?'alt':'sym');return}
    const now=Date.now();
    upper(shift===2?0:shift===1?now-lastShift.current<450?2:0:1);
    lastShift.current=now;
  };
  const keyRow=(text,index)=>{
    const keys=Array.from(text).map((c,i)=>{
      const value=shift&&!extra?c.toLocaleUpperCase(lang):c;
      const alt=!secret&&!extra&&prefs.alternates!==false?alternatives[c]:undefined;
      const choices=alt&&variants[c];
      return <Key key={i} variants={shift?choices?.toUpperCase():choices} data-letter={!secret&&!extra?'':undefined} alternate={shift?alt?.toUpperCase():alt} run={held=>{typeLetter(held||value);if(shift===1)upper(0)}}>{value}</Key>
    });
    const tail=index===2;
    const shiftButton=<Key key="shift" label="Регистр" className="keysAction" active={shift>0} run={toggleShift}>
      {symbol?(extra==='sym'?'1/2':'2/2'):extra? 'ABC':<ArrowBigUp fill={shift===2?'currentColor':'none'}/>}</Key>;
    return <div className={'keyLine keysRow'+index} key={index}>
      {tail&&(extra==='emoji'?<Key className="keysAction" run={()=>layout('')}>ABC</Key>:shiftButton)}
      {keys.slice(0,Math.ceil(keys.length/2))}{split&&<i/>}{keys.slice(Math.ceil(keys.length/2))}
      {tail&&<Key className="keysAction" label="Удалить символ" repeat run={back}><Delete/></Key>}
    </div>
  };
  return <Typing.Provider value={prefs}><section onPointerDownCapture={e=>{
    if(e.target.closest('button')&&!e.target.closest('[data-letter],.keySuggestions'))setWord('');
  }} className={'tabKeys'+(floating?' floatingKeys':'')+(split?' splitKeys':'')+(kbWidth<550?' thinKeys':'')}
    role="group" aria-label="Экранная клавиатура" style={external?{'--keyRows':rows,height:'100vh',width:'100vw',top:0}:boardStyle} onContextMenu={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()}>
    <div className="keyTools">
      <Key label="Параметры клавиатуры" active={menu==='prefs'} run={()=>options(menu==='prefs'?false:'prefs')}><Settings/></Key>
      {!secret&&<Key label="Эмодзи" active={extra==='emoji'} run={()=>{layout(extra==='emoji'?'':'emoji');options(false)}}><Smile/></Key>}
      {!secret&&<Key label="Изменить текст" active={menu==='edit'} run={()=>options(menu==='edit'?false:'edit')}><TextCursorInput/></Key>}
      {!secret&&<Key label="История буфера" active={menu==='clips'} run={()=>{if(menu==='clips')options(false);else{history('list');options('clips')}}}><ClipboardList/></Key>}
      <Key label="Курсор влево" repeat run={()=>cursor(input,-1)}><ChevronLeft/></Key>
      {floating&&<button type="button" className="keysDrag" aria-label="Переместить клавиатуру" onPointerDown={e=>{
        e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:(external?e.screenX:e.clientX)-left,y:(external?e.screenY:e.clientY)-top}
      }} onPointerMove={e=>{
        const d=drag.current;if(e.pointerId===d?.id)place({x:(external?e.screenX:e.clientX)-d.x,y:(external?e.screenY:e.clientY)-d.y})
      }} onLostPointerCapture={()=>drag.current=null}><GripHorizontal/></button>}
      <Key label="Курсор вправо" repeat run={()=>cursor(input,1)}><ChevronRight/></Key>
      <Key label="Режим клавиатуры" active={menu==='layout'} run={()=>options(menu==='layout'?false:'layout')}><Keyboard/></Key>
      {external&&!floating&&<Key label={atTop?'Клавиатура внизу':'Клавиатура вверху'} run={()=>raise(!atTop)}><ArrowUpDown/></Key>}
      <Key label="Скрыть клавиатуру" run={done}><ChevronDown/></Key>
    </div>
    {!menu&&!secret&&suggestions.length>0&&<div className="keySuggestions">
      {suggestions.map(v=><button key={v} onClick={()=>complete(v)}>{v}</button>)}
    </div>}
    {menu==='clips'&&!secret?<div className="keyClips">
      <div className="clipActions">
        <button onClick={()=>history('save')}>Сохранить текущий текст</button>
        <button onClick={()=>history('clear')} aria-label="Очистить историю"><Trash2/></button>
        <button onClick={()=>options(false)}>Готово</button>
      </div>
      <div className="clipList">{clips.length?clips.map(c=><div key={c.id}>
        <button onClick={()=>pasteClip(c.id)}>{c.preview}</button>
        <button aria-label="Удалить фрагмент" onClick={()=>history('remove',c.id)}><Trash2/></button>
      </div>):<span>Нет сохранённых фрагментов</span>}</div>
    </div>:menu==='edit'&&!secret?<Editor input={input} finish={()=>options(false)}/>:menu?<div className="keyOptions">
      {menu==='layout'?<div>{layouts.map(([mode,title,I])=><Key key={mode} disabled={(mode==='split'&&!wide)||(mode==='floating'&&(width<495||height<380))} active={mode===(split?'split':floating?'floating':'standard')} run={()=>{change('mode',mode);options(false);place(null);raise(false)}}>
        <I/>{title}</Key>)}</div>:<><strong>Размер и раскладка</strong><div>
        <Key active={prefs.numbers} run={()=>change('numbers',!prefs.numbers)}>Ряд цифр</Key>
        <Key disabled={!prefs.size} label="Уменьшить клавиатуру" run={()=>change('size',prefs.size-1)}><Minus/></Key>
        <Key disabled={prefs.size===2} label="Увеличить клавиатуру" run={()=>change('size',prefs.size+1)}><Plus/></Key>
        <Key label="Готово" run={()=>options(false)}><Check/></Key>
      </div></>}
    </div>:<div className="keysBody" {...gestures}>
      {numbers&&keyRow('1234567890',-1)}
      {letters.map(keyRow)}
      <div className="keyLine keysLast">
        <Key className="keysAction" label="Символы" run={()=>{layout(symbol?'':'sym');upper(0)}}>{symbol?lang==='ru'?'АБВ':'ABC':'!#1'}</Key>
        {!secret&&<Key className="keysAction" label="Сменить язык" run={toggle}><Globe/></Key>}
        {punctuation(',')}
        {split?<><Space {...{input,lang,flip:toggle}}/><i/><Space {...{input,lang,flip:toggle}}/></>:<Space {...{input,lang,flip:toggle}}/>}
        {punctuation('.')}
        {external?<Key className="keysAction keysEnter" label={shift===1?'Перенос строки':'Ввод'} run={()=>{
          api.externalKeys('key',shift===1?'shift-enter':'enter');if(shift===1)upper(0);
        }}><CornerDownLeft/></Key>:<Key className="keysAction" label="Завершить ввод" run={done}><Check/></Key>}
      </div>
    </div>}
  </section></Typing.Provider>
}

export default function TouchKeyboard(){
  const [input,target]=useState(null);
  const [auto]=useAutoKeys();
  useLayoutEffect(()=>{if(auto===false)target(null)},[auto]);
  useEffect(()=>{
    let touch=null,id=0;
    const open=el=>{
      if(auto===false||!editable(el)||document.activeElement!==el)return;
      target(el);
    };
    const start=e=>{
      touch=null;
      if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
      const el=e.target.closest('input')||e.target.closest('label')?.control;
      if(!editable(el))return;
      touch=el;
      el.inputMode='none';
    };
    const focus=e=>{if(touch===e.target)open(e.target)};
    const click=()=>{if(touch)open(touch);touch=null};
    const cancel=()=>{touch=null};
    const blur=()=>{
      cancelAnimationFrame(id);id=requestAnimationFrame(()=>{
        target(cur=>document.activeElement===cur?cur:null);
      });
    };
    const key=e=>{
      if(document.activeElement!==input||!input)return;
      if(e.key==='Escape'||e.key==='BrowserBack'){e.preventDefault();e.stopImmediatePropagation();dismissKeys()}
      else if(e.key!=='Shift'&&e.key!=='Control'&&e.key!=='Alt')target(null);
    };
    const close=()=>target(null);
    document.addEventListener('pointercancel',cancel,true);
    document.addEventListener('pointerdown',start,true);document.addEventListener('focusin',focus,true);
    document.addEventListener('click',click,true);document.addEventListener('focusout',blur,true);
    window.addEventListener('keydown',key,true);window.addEventListener('blur',close);
    return ()=>{
      cancelAnimationFrame(id);
      document.removeEventListener('pointercancel',cancel,true);
      document.removeEventListener('pointerdown',start,true);document.removeEventListener('focusin',focus,true);
      document.removeEventListener('click',click,true);document.removeEventListener('focusout',blur,true);
      window.removeEventListener('keydown',key,true);window.removeEventListener('blur',close);
    };
  },[input,auto]);
  useLayoutEffect(()=>{
    if(!input)return;
    const snip=location.hash==='#snip';
    if(snip)api?.snip?.('keyboard',true);
    hide=()=>{target(null);if(document.activeElement===input)input.blur()};
    return ()=>{hide=null;if(snip)api?.snip?.('keyboard',false)};
  },[input]);
  if(!input)return null;
  return <Board key={input.type+input.autocomplete+input.placeholder} input={input} done={dismissKeys}/>;
}
