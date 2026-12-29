import React,{useEffect} from 'react';
import {ChevronLeft,ChevronRight,Check} from 'lucide-react';
import {fonts,sizes} from './typography.mjs';

export default function FontSettings({type,setType,back,question,ask,tell,scroll}){
  const faces=question==='font';
  const index=sizes.indexOf(type.fontSize);
  useEffect(()=>{scroll.current.scrollTop=0},[faces,scroll]);
  const update=async patch=>{
    const next={...type,...patch};
    setType(next);
    if(!await window.androidShell.preferences('typography',next).catch(()=>false)){
      setType(type);
      tell('Не удалось применить шрифт');
    }
  };
  const size=i=>update({fontSize:sizes[i]});
  const toggle=()=>update({bold:!type.bold});
  return <div className="typePrefs">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{faces?'Стиль шрифта':'Размер и стиль шрифта'}</header>
    {faces?<section role="radiogroup" aria-label="Стиль шрифта">
      {fonts.map((font,i)=><div key={font} className="prefLine">
        <button className="prefRow" style={{fontFamily:font}} role="radio" aria-checked={type.font===font}
          onClick={()=>{update({font});back()}}>
          <span>{i?font:'По умолчанию'}{!i&&<small>{font}</small>}</span>
          {type.font===font&&<Check size={21}/>}
        </button>
      </div>)}
    </section>:<>
      <div className="typeSample" aria-label="Пример текста">
        <div>Вот так будет выглядеть текст.</div>
        <div>Так удобно читать?</div>
      </div>
      <section>
        <div className="prefLine">
          <button className="prefRow" data-face onClick={()=>ask('font')}>
            <span>Стиль шрифта<small>{type.font===fonts[0]?'По умолчанию':type.font}</small></span><ChevronRight size={18}/>
          </button>
        </div>
        <div className="prefLine">
          <button className="prefRow" onClick={toggle}>Жирный шрифт</button>
          <button role="switch" aria-label="Жирный шрифт" aria-checked={type.bold} onClick={toggle}><i/></button>
        </div>
      </section>
      <section className="typeSize">
        <label htmlFor="typeScale">Размер шрифта</label>
        <div>
          <button aria-label="Уменьшить шрифт" disabled={!index} onClick={()=>size(index-1)}>А</button>
          <div className="typeRail" style={{'--fill':100*index/(sizes.length-1)+'%'}}>
            <div aria-hidden="true">{sizes.map((s,i)=><i key={s} data-on={i<=index}/>)}</div>
            <input id="typeScale" type="range" min="0" max={sizes.length-1} step="1" value={index}
              aria-valuetext={type.fontSize+'%'} onChange={e=>size(+e.target.value)}/>
          </div>
          <button aria-label="Увеличить шрифт" disabled={index===sizes.length-1} onClick={()=>size(index+1)}>А</button>
        </div>
      </section>
    </>}
  </div>;
}
