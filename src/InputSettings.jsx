import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Keyboard,Languages,Settings2,Command} from 'lucide-react';
import {Range,useInputDevices} from './PointerSettings';
import {KeyGuide} from './KeyGuide';
import {KeyboardSettings} from './TouchKeyboard';

const api=window.androidShell;
const languages=new Intl.DisplayNames(['ru'],{type:'language'});
function label(code){
  try{
    const name=languages.of(code);
    return name[0].toLocaleUpperCase('ru')+name.slice(1);
  }catch{return code}
}
function RepeatTest(){
  const [current,set]=useState(null);
  return <button className="repeatTest" onClick={e=>e.currentTarget.focus()} onFocus={()=>set(0)}
    onBlur={()=>set(null)} onKeyDown={e=>{
      if(e.code!=='Space')return;
      e.preventDefault();set(n=>e.repeat?n+1:1);
    }} onKeyUp={e=>{if(e.code==='Space')e.preventDefault()}}>
    <span>Проверка повтора<small>{current===null?'Коснитесь здесь, затем удерживайте пробел':current?'Нажатий пробела · '+current:'Удерживайте пробел на клавиатуре'}</small></span>
    <span aria-hidden="true">{[0,1,2,3,4].map(n=><i key={n} className={current&&(current-1)%5===n?'lit':''}/>)}</span>
  </button>
}
export function InputSettings({back,question,ask,tell,system,scroll}){
  const {data,saving,change}=useInputDevices(tell),[auto,set]=useState(null),[busy,wait]=useState(false);
  const pos=useRef(0),sub=question?.inputPage;
  const show=inputPage=>{pos.current=scroll.current?.scrollTop||0;ask({inputPage})};
  React.useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=sub?0:pos.current},[sub,scroll]);
  useEffect(()=>{
    let live=true,seq=0;
    const off=api.listen(data=>{if(typeof data?.keyAuto==='boolean'){seq++;set(data.keyAuto)}});
    api.keyLayout().then(result=>{if(live&&!seq&&typeof result?.auto==='boolean')set(result.auto)}).catch(()=>{});
    return ()=>{live=false;off?.()};
  },[sub]);
  const flip=async()=>{
    if(auto==null||busy)return;
    wait(true);
    const next=await api.keyLayout('auto',!auto).catch(()=>null);
    if(typeof next?.auto==='boolean')set(next.auto);else tell('Не удалось обновить настройки клавиатуры');
    wait(false);
  };
  if(sub==='keyboard')return <KeyboardSettings {...{back,tell}}/>;
  if(sub==='shortcuts')return <KeyGuide {...{back,tell}}/>;
  function row(key,title,Icon,hint){
    return <div className="prefLine"><button className="prefRow" data-input={key} aria-label={title}
      onClick={()=>['keyboard','shortcuts'].includes(key)?show(key):system(key)}><Icon size={19}/>
      <span>{title}{hint&&<small>{hint}</small>}</span><ChevronRight size={18}/></button></div>;
  }
  return <div className="pointerPage inputPage">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Клавиатура и ввод</header>
    <section>
      <div className="prefLine"><button className="prefRow" onClick={flip} disabled={auto==null||busy}>
        <span>Показывать экранную клавиатуру в DeX<small>При касании поля ввода в приложении</small></span></button>
        {auto!=null&&<button role="switch" aria-checked={auto} aria-label="Показывать экранную клавиатуру в DeX" disabled={busy} onClick={flip}><i/></button>}
      </div>
      {row('keyboard','Экранная клавиатура',Keyboard,'Язык, размер и расположение клавиш')}
    </section>
    <h3>Физическая клавиатура</h3>
    <section>
      {row('languageInput','Языки ввода',Languages,data?.languages?.map(label).join(' · '))}
      {row('shortcuts','Сочетания клавиш DeX',Command)}
    </section>
    {data===null&&<p role="status">Не удалось прочитать параметры повтора клавиш</p>}
    {data?.delay!=null&&data.rate!=null&&<section>
      <Range name="delay" label="Задержка перед повтором" value={data.delay} min={0} cap={3} change={change}
        unit={n=>'≈ '+(n+1)*250+' мс'} legend={['Короче','Дольше']} disabled={!!saving}/>
      <Range name="rate" label="Скорость повтора" value={data.rate} min={0} cap={31} change={change} disabled={!!saving}/>
      <RepeatTest/>
    </section>}
    <section>{row('typing','Параметры ввода Windows',Settings2)}</section>
  </div>;
}
