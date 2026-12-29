import React from 'react';
import {ArrowLeft,ChevronRight} from 'lucide-react';
import {intervals} from './noticeRepeat.mjs';
export default function RepeatNotices({value,change,Key,back,apps}){
  const update=(key,v)=>change({...value,[key]:v});
  return <div className="noticeSettings noticeOrder repeatNotices">
    <header><Key title="Назад" onClick={back}><ArrowLeft/></Key><strong>Повтор уведомлений</strong></header>
    <section><div className="ownerPref">
      <button role="switch" aria-checked={value.enabled} onClick={()=>update('enabled',!value.enabled)}>
        <span>Напоминать в доке<small>Пока уведомление остаётся в шторке</small></span><i/>
      </button>
    </div></section>
    <button className="windowsNotices repeatSenders" onClick={apps}>
      <span>Приложения для повтора<small>{value.selected.length?'Выбрано · '+value.selected.length:'Выберите приложения'}</small></span><ChevronRight size={18}/>
    </button>
    <section><h2>Интервал повтора</h2>
      <div className="repeatTime" role="group" aria-label="Интервал повтора">
        {intervals.map(n=><button key={n} data-minutes={n} onClick={()=>update('interval',n)} aria-pressed={value.interval===n}>{n} мин</button>)}
      </div>
    </section>
    <section><div className="ownerPref">
      <button role="switch" aria-checked={value.sound} onClick={()=>update('sound',!value.sound)}>
        <span>Звуковой сигнал<small>Системный звук при повторе</small></span><i/>
      </button>
    </div>
    <small>В режиме «Не беспокоить» оболочки и во время фокусировки напоминания приостановлены.</small></section>
  </div>;
}
