import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeft,Bell,ChevronDown,ChevronUp,ExternalLink,History} from 'lucide-react';
import {AppMark} from './Organize';
import './notice-archive.css';

const api=window.androidShell;
export default function NoticeArchive({Key,back,clock,onLaunched,standalone=false}){
  const [data,set]=useState(),[group,expand]=useState(''),[item,pick]=useState('');
  const [question,ask]=useState(''),[busy,wait]=useState(false),[error,warn]=useState('');
  const loading=useRef(false),revision=useRef(0);
  async function run(op,token){
    if(loading.current)return;
    loading.current=true;
    if(op!=='read')wait(true);
    const current=++revision.current;
    const result=await (standalone?api.preferences('noticeHistory',{op,token}):api.notifications({action:'history',op,token})).catch(()=>null);
    if(current!==revision.current)return;
    wait(false);loading.current=false;
    if(result?.status==='ok'){
      warn('');
      if(op==='open'){onLaunched();return}
      if(op!=='read'){ask('');expand('');pick('')}
      set(result);
    }else if(result?.status==='locked'){
      set(result);warn('Не удалось прочитать сохранённую историю.');
    }else warn(op==='open'?'Не удалось открыть приложение.':result?.status==='denied'?
      'У оболочки нет доступа к уведомлениям Windows.':'История недоступна. Повторите попытку.');
  }
  useEffect(()=>{
    run('read');
    return ()=>{revision.current++;loading.current=false};
  },[]);
  useEffect(()=>{
    if(!data?.enabled||question)return;
    const timer=setInterval(()=>run('read'),10000);
    return ()=>clearInterval(timer);
  },[data?.enabled,question]);
  const leave=()=>{
    if(busy)return;
    if(question)ask('');
    else if(item)pick('');
    else if(group)expand('');
    else back();
  };
  useEffect(()=>{
    const event=standalone?'archive-back':'shade-back';
    const onBack=e=>{
      if(!standalone||busy||question||item||group){e.preventDefault();leave()}
    };
    window.addEventListener(event,onBack);
    return ()=>window.removeEventListener(event,onBack);
  });
  const apps=new Map(data?.apps?.map(a=>[a.source,a]));
  const rows=data?.items||[],now=Date.now();
  const recent=rows.filter(n=>n.dismissed||n.until>now).sort((a,b)=>Math.max(b.dismissed,b.until>now?b.time:0)-Math.max(a.dismissed,a.until>now?a.time:0)).slice(0,6);
  const byApp=new Map();
  for(const row of rows){
    if(!byApp.has(row.source))byApp.set(row.source,[]);
    byApp.get(row.source).push(row);
  }
  function card(row,summary=false){
    const app=apps.get(row.source),id=(summary?'r':'a')+row.token,opened=item===id;
    const time=new Date(row.time);
    return <div className="archiveRow" key={id}>
      <button aria-expanded={opened} onClick={()=>pick(opened?'':id)}>
        {summary&&<AppMark item={app}/>}
        <span>
          <small>{summary&&app.name}{row.until>now&&' · Отложено'}<time>{time.toDateString()!==new Date(now).toDateString()?'Вчера ':''}{clock(time)}</time></small>
          <b>{row.title||row.body||app.name}</b>
          {!!row.title&&row.body&&<span>{row.body}</span>}
        </span>
      </button>
      {opened&&app.canOpen&&<button className="archiveOpen" onClick={()=>run('open',row.token)} disabled={busy}>
        <ExternalLink size={16}/>Открыть приложение
      </button>}
    </div>;
  }
  return <div className="noticeSettings archivePage">
    <header><Key title="Назад" onClick={leave}><ArrowLeft/></Key><strong>История уведомлений</strong></header>
    {error&&<p role="alert">{error}</p>}
    {!data&&error&&<button className="windowsNotices" onClick={()=>run('read')}>Повторить</button>}
    {question?<div role="alertdialog" aria-modal="true" aria-label="Удаление истории" className="archiveQuestion">
      <strong>{question==='clear'?'Очистить историю?':'Выключить историю?'}</strong>
      <p>Записи будут удалены. Уведомления в шторке сохранятся.</p>
      <footer><button disabled={busy} onClick={()=>ask('')}>Отмена</button>
        <button disabled={busy} onClick={()=>run(question)}>{question==='clear'?'Очистить':'Выключить'}</button></footer>
    </div>:data?.status==='locked'?<button className="windowsNotices" onClick={()=>ask('disable')}>Удалить историю</button>:data&&<>
      <div className="ownerPref"><button role="switch" aria-checked={data.enabled} disabled={busy}
        aria-label="История уведомлений" onClick={()=>data.enabled?ask('disable'):run('enable')}>
        {data.enabled?'Включено':'Выключено'}<i/></button></div>
      {!rows.length?<div className="archiveEmpty">
        {data.enabled?<Bell/>:<History/>}
        <b>{data.enabled?'Уведомлений пока нет':'История выключена'}</b>
        <p>После включения здесь появятся новые уведомления за последние 24 часа, в том числе закрытые и отложенные.</p>
        <p>Оболочка хранит на этом ПК до 500 записей с текстом сообщений. При отключении история удаляется.</p>
      </div>:<>
        {recent.length>0&&<><h3>Недавно закрытые и отложенные</h3><div className="archiveList">{recent.map(n=>card(n,true))}</div></>}
        <h3>За последние 24 часа</h3>
        <div className="archiveList">{Array.from(byApp,([source,list])=>{
          const app=apps.get(source),opened=group===source;
          return <div key={source}>
            <button className="archiveGroup" aria-expanded={opened} onClick={()=>{expand(opened?'':source);pick('')}}>
              <AppMark item={app}/><span>{app.name}</span><small>{list.length}</small>{opened?<ChevronUp/>:<ChevronDown/>}
            </button>
            {opened&&list.map(n=>card(n))}
          </div>
        })}</div>
        <button className="archiveClear" onClick={()=>ask('clear')}>Очистить историю</button>
      </>}
    </>}
  </div>;
}
