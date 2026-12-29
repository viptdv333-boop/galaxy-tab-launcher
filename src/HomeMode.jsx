import React,{useState} from 'react';
import {ChevronLeft,Check,ArrowUp,Search} from 'lucide-react';
import './home-mode.css';

const modes=['Главный экран и экран приложений','Только главный экран'];
function Preview({only}){
  return <span className="modePreview" aria-hidden="true">
    <span className="modeMini">
      {Array.from({length:15},(_,i)=><i key={i} style={{opacity:only||[0,1,4,7,8,11,12,14].includes(i)?1:0}}/>)}
    </span>
    {only?<span className="modeDots"><i/><i/><i/></span>:<ArrowUp size={19}/>}
    <span className="modeMini"><i/><i/><i/><i/><i/></span>
  </span>;
}
export default function HomeMode({only,apply,back}){
  const [draft,setDraft]=useState(only);
  return <section className="wLibrary glass homeMode" role="dialog" aria-label="Макет главного экрана">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button><strong>Макет главного экрана</strong></header>
    <div className="modeOptions" role="radiogroup" aria-label="Макет">
      {modes.map((title,i)=><button key={title} role="radio" aria-checked={draft===!!i} onClick={()=>setDraft(!!i)}>
        <Preview only={!!i}/><span>{title}</span><span className="modeCheck">{draft===!!i&&<Check size={16} strokeWidth={3}/>}</span>
      </button>)}
    </div>
    <p aria-live="polite">{draft?<><Search size={19}/>Все приложения на рабочих столах. Проведите вверх, чтобы открыть поиск и подсказки.</>:<><ArrowUp size={19}/>Проведите вверх на главном экране, чтобы открыть экран приложений.</>}</p>
    <footer><button onClick={back}>Отмена</button><button data-apply-layout disabled={draft===only} onClick={()=>apply(draft)}>Применить</button></footer>
  </section>;
}
