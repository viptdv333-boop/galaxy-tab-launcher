import React,{useEffect,useRef,useState} from 'react';
import {Check,Copy,ChevronLeft,LoaderCircle,RefreshCw} from 'lucide-react';

const api=(...args)=>window.androidShell.snip(...args);
const languages=new Intl.DisplayNames(['ru'],{type:'language'});
export default function ShotText({picture,back,done}){
  const [data,set]=useState(),[loading,wait]=useState(true),[error,fail]=useState('');
  const [selected,select]=useState(new Set()),[copying,block]=useState(false);
  const page=useRef(),list=useRef(),run=useRef(0);
  const lines=data?.lines||[],count=selected.size;
  const all=count===lines.length;
  async function scan(lang='auto'){
    const id=++run.current;
    wait(true);fail('');
    const result=await api('recognize',lang).catch(()=>null);
    if(id!==run.current)return;
    if(result?.lines){
      set(result);select(new Set());
      if(page.current)page.current.scrollTop=0;
      if(list.current)list.current.scrollTop=0;
    }else fail(({size:'Снимок слишком большой. Обрежьте нужную область.',language:'В Windows нет доступного языка распознавания.'})[result?.error]||'Не удалось распознать текст');
    wait(false);
  }
  useEffect(()=>{scan();return ()=>{run.current++}},[]);
  const toggle=(i,image=false)=>{
    const next=new Set(selected);
    if(next.has(i))next.delete(i);else next.add(i);
    select(next);
    const target=image?list:page;
    target.current?.querySelector('[data-line="'+i+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  const copy=async()=>{
    if(copying||loading||!lines.length)return;
    block(true);fail('');
    const indices=lines.map((_,i)=>i).filter(i=>!count||selected.has(i));
    if(await api('copy-text',indices).catch(()=>false)){done();return;}
    fail('Не удалось скопировать текст');block(false);
  };
  return <main className="shotUI readShot" aria-busy={loading||copying}>
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>
      <strong>Извлечь текст</strong>
      {data?.languages.length>1&&<select aria-label="Язык распознавания" value={data.language} onChange={e=>scan(e.target.value)} disabled={loading||copying}>
        {data.languages.map(tag=><option key={tag} value={tag}>{languages.of(tag.split('-')[0])}</option>)}
      </select>}
    </header>
    <div className="readPhoto" ref={page}>
      <div><img alt="Снимок экрана" draggable="false" src={picture.url}/>
        {!loading&&lines.map(({x,y,w,h},i)=><button key={i} data-line={i} aria-hidden="true" tabIndex={-1} disabled={copying}
          className={selected.has(i)?'marked':''} onClick={()=>toggle(i,true)}
          style={{left:x*100/picture.width+'%',top:y*100/picture.height+'%',width:w*100/picture.width+'%',height:h*100/picture.height+'%'}}/>)}
      </div>
    </div>
    <div className="readList" ref={list}>
      {loading?<p role="status"><LoaderCircle/>Распознавание…</p>:<>
        {error&&<p role="alert">{error}<button aria-label="Повторить" onClick={()=>scan()}><RefreshCw/></button></p>}
        {!error&&!lines.length&&<p role="status">Текст не найден</p>}
        {!!lines.length&&<>
          <button className="chooseLines" role="checkbox" aria-checked={all?true:count?'mixed':false}
            disabled={copying} onClick={()=>select(new Set(all?[]:lines.keys()))}>
            <i>{all?<Check/>:count?'−':''}</i>{all?'Снять выделение':'Выбрать всё'}{!!count&&<b>{count}</b>}
          </button>
          {lines.map(({text},i)=><button key={i} role="checkbox" aria-checked={selected.has(i)} data-line={i} onClick={()=>toggle(i)} disabled={copying}>
            <i>{selected.has(i)&&<Check/>}</i><span>{text}</span>
          </button>)}
        </>}
      </>}
    </div>
    <footer><button onClick={copy} disabled={loading||copying||!lines.length}><Copy size={20}/>{count&&!all?'Копировать выбранное':'Копировать всё'}</button></footer>
  </main>;
}
