import React,{useEffect,useState} from 'react';
import {ChevronLeft,Keyboard} from 'lucide-react';
const names={home:'Домой',back:'Назад',recent:'Недавние приложения',notifications:'Уведомления',quick:'Быстрые настройки',search:'Поиск приложений',shortcuts:'Сочетания клавиш'};
function Line({title,keys}){
  return <div className="prefLine keyCommand">
    <span>{title}</span>
    {keys?<span aria-label={keys}>{keys.split('+').map(k=><kbd key={k}>{k}</kbd>)}</span>:<small>Недоступно</small>}
  </div>;
}
export function KeyGuide({back,tell}){
  const [data,set]=useState(null),[busy,lock]=useState(false);
  const read=async value=>{
    lock(true);
    try{
      const result=await (value===undefined?window.androidShell.preferences('shortcuts'):window.androidShell.preferences('shortcuts',value));
      if(!Array.isArray(result?.rows))throw Error();
      set(last=>({...last,...result}));
    }catch{tell('Не удалось получить сочетания клавиш')}
    finally{lock(false)}
  };
  useEffect(()=>{read()},[]);
  return <div className="keyGuide">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Сочетания клавиш DeX</header>
    {!data?<button className="prefRow" disabled={busy} onClick={()=>read()}>{busy?'Загрузка…':'Повторить'}</button>:<>
      <section>
        <div className="prefLine">
          <button className="prefRow" disabled={busy} onClick={()=>read(!data.enabled)}><Keyboard size={22}/>{data.enabled?'Включено':'Выключено'}</button>
          <button role="switch" aria-label="Сочетания клавиш DeX" aria-checked={data.enabled} disabled={busy} onClick={()=>read(!data.enabled)}><i/></button>
        </div>
      </section>
      {data.enabled?<section>{data.rows.map(r=><Line key={r.action} title={names[r.action]} keys={r.key}/>)}</section>:
        <p className="keyTip">Включите сочетания, чтобы управлять рабочим столом и панелями с физической клавиатуры.</p>}
      <h3>Системные сочетания</h3>
      <section>
        <Line title="Переключить окно" keys="Alt+Tab"/>
        <Line title="Закрыть окно" keys="Alt+F4"/>
        <Line title="Заблокировать экран" keys="Win+L"/>
        <Line title="Снимок экрана" keys={data.snip?'Win+Shift+S':null}/>
        <Line title="Android / Windows" keys={data.switcher?'Ctrl+Alt+F10':null}/>
      </section>
      <p className="keyTip">Системные сочетания работают независимо от переключателя DeX.</p>
    </>}
  </div>;
}
