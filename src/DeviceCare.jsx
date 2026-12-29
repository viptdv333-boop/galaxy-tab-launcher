import {formatLocale} from './locale-format.mjs';
import {clock} from './clock.mjs';
import React,{useState,useEffect,useRef,useLayoutEffect} from 'react';
import {Trash2,RefreshCw,ChevronLeft,ChevronRight,MemoryStick,HardDrive,FolderSearch,Copy,ArrowUpRight,Usb,Check,FolderOpen} from 'lucide-react';
import './device-care.css';

const api=window.androidShell;
const bytes=n=>{
  if(!Number.isFinite(n))return '—';
  const i=Math.max(0,Math.min(4,Math.floor(Math.log2(Math.max(n,1))/10)));
  return Number((n/1024**i).toFixed(i>=3?2:1)).toLocaleString(formatLocale())+' '+['Б','КБ','МБ','ГБ','ТБ'][i];
};
const count=n=>n.toLocaleString(formatLocale());
const parts=['Изображения','Видео','Аудио','Документы','Архивы и образы','Модели','Другие файлы'];
const hues=['#db62a9','#925df6','#ef655d','#397ced','#dda134','#2aaf9a','#8997a9'];
const query=(...args)=>api.deviceCare(...args).catch(()=>null);

function useSnapshot(mode,paused=false){
  const [data,set]=useState(),[busy,wait]=useState(false);
  const ticket=useRef(0);
  async function refresh(){
    const seq=++ticket.current;
    wait(true);
    const result=await query(mode);
    if(ticket.current===seq){set(result);wait(false)}
  }
  useEffect(()=>{
    if(paused)return;
    refresh();
    const update=()=>{if(!document.hidden)refresh()};
    const timer=setInterval(update,mode==='memory'?12000:30000);
    document.addEventListener('visibilitychange',update);
    return ()=>{ticket.current++;clearInterval(timer);document.removeEventListener('visibilitychange',update)};
  },[mode,paused]);
  return {data,busy,refresh};
}
function Meter({total,free,memory=false,groups=[]}){
  const used=Math.max(0,total-free),pct=total?Math.round(100*used/total):0;
  const Icon=memory?MemoryStick:HardDrive;
  const apps=groups.reduce((sum,g)=>sum+g.bytes,0);
  const breakdown=memory&&apps>0&&apps<=used;
  return <section className="careMeter">
    <div><Icon size={24}/><strong>{pct}%</strong><span>{bytes(used)} из {bytes(total)}</span></div>
    <progress value={used} max={total} aria-label={memory?'Занято оперативной памяти':'Занято места'}/>
    <small>{memory?'Доступно':'Свободно'} {bytes(free)}</small>
    {breakdown&&<dl className="careRam"><div><dt>Процессы в списке</dt><dd>{bytes(apps)}</dd></div>
      <div><dt>Остальное</dt><dd>{bytes(used-apps)}</dd></div></dl>}
  </section>;
}
export function DeviceOverview({open}){
  const {data}=useSnapshot('summary');
  if(!data)return null;
  const disk=data.disks.find(d=>d.system)||data.disks[0];
  return <section className="carePreview">
    {[[disk,'storage',HardDrive,'Диск '+disk?.root.slice(0,2)],[data,'memory',MemoryStick,'ОЗУ']].map(([info,key,Icon,name])=>info&&
      <button key={key} onClick={()=>open(key)}><span><Icon size={18}/>{name}</span>
        <progress max={info.total} value={info.total-info.free}/><small>{bytes(info.free)} доступно</small></button>)}
  </section>;
}
export function DeviceCare({detail,back,tell,system,question,ask,scroll}){
  const memory=detail==='memory';
  const {data,busy,refresh}=useSnapshot(memory?'memory':'summary',!!question);
  const [root,select]=useState(''),[report,setReport]=useState(),[scanning,scan]=useState(false);
  const active=useRef(0),before=useRef(0);
  useEffect(()=>()=>{active.current++;if(!memory)query('cancel')},[memory]);
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=question?0:before.current},[question]);
  const drive=data?.disks?.find(d=>d.root===root)||data?.disks?.find(d=>d.system)||data?.disks?.[0];
  const result=report?.root===drive?.root?report:null;
  const page=question?.group||question?.file;
  const show=target=>{before.current=scroll.current.scrollTop;ask(target)};
  function cancel(){
    active.current++;scan(false);query('cancel');
  }
  async function analyze(){
    if(scanning||!drive)return;
    const seq=++active.current;
    scan(true);
    const next=await query('folder',drive.root);
    if(active.current!==seq)return;
    scan(false);
    if(next?.status==='ok')setReport({...next,root:drive.root,stamp:Date.now()});
    else if(next?.status==='wrong-drive')tell('Выберите папку на диске '+drive.root);
    else if(next?.status!=='cancelled')tell('Не удалось прочитать папку. Проверьте доступ или выберите другую.');
  }
  const heading=question?.group?'Процессы':question?.file?'Сведения о файле':memory?'Оперативная память':'Память устройства';
  return <div className="carePage">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>{heading}
      {!page&&<button aria-label="Обновить" onClick={refresh} disabled={busy||scanning}><RefreshCw size={19}/></button>}</header>
    {question?.group?<><section className="careDetail"><strong>{page.name}</strong><small>{bytes(page.bytes)}</small></section>
      <section>{page.items.map(item=><div className="prefLine careStat" key={item.id}>PID {item.id}<span>{bytes(item.bytes)}</span></div>)}</section>
      <p>Данные на момент открытия списка.</p></>:question?.file?
      <><section className="careDetail"><strong>{page.name.split('\\').at(-1)}</strong><small>{parts[page.kind]} · {bytes(page.bytes)}</small>
        <p>{page.name}</p><button className="prefRow" onClick={async()=>tell(await query('copy',question.index)?'Путь скопирован':'Не удалось скопировать путь')}>Скопировать путь<Copy size={18}/></button></section></>
      :!data?<p>{data===null?'Не удалось прочитать данные. Нажмите «Обновить».':'Загрузка…'}</p>:memory?<><Meter {...data} memory/>
      <h3>Приложения и процессы</h3>
      <p>Показана собственная физическая память процессов текущего сеанса. В общий расход также входят Windows, драйверы и общая память.</p>
      {!!data.skipped&&<p>Без доступа к процессам — {data.skipped}</p>}
      <section>{data.groups.map(group=><div className="prefLine" key={group.name}>
        <button className="prefRow careItem" onClick={()=>show({group})}><span>{group.name}{group.items.length>1&&<small>Процессов — {group.items.length}</small>}</span>
          <b>{bytes(group.bytes)}</b><ChevronRight size={17}/></button></div>)}</section>
      {!data.groups.length&&<p>Windows не предоставила сведения об отдельных процессах.</p>}</>
      :<>{drive?<><section className="careDrives">
        {data.disks.map(d=>{const Icon=d.removable?Usb:HardDrive;
          return <div className="prefLine" key={d.root}><button className="prefRow careItem" aria-pressed={drive===d} disabled={scanning} onClick={()=>{
            if(d!==drive){cancel();setReport(null);select(d.root)}
          }}><Icon size={20}/><span>{d.label||'Локальный диск'} ({d.root.slice(0,2)})<small>{d.format}{d.system?' · Системный диск':''}</small></span>
          <b>{bytes(d.total)}</b>{drive===d&&<Check size={18}/>}</button></div>})}
        </section><Meter {...drive}/>
        {drive.available!==drive.free&&<p>Доступно пользователю {bytes(drive.available)}</p>}
        <section><button className="prefRow careAnalyze" onClick={scanning?cancel:analyze}><FolderSearch size={21}/>
          <span>{scanning?'Остановить анализ':'Анализ папки'}<small>{scanning?'Чтение размеров файлов…':'Выберите папку на диске '+drive.root.slice(0,2)}</small></span><ChevronRight size={17}/></button></section>
        {result&&!scanning&&<>
          <section className="careDetail"><strong><FolderOpen size={18}/> {bytes(result.total)}</strong>
            <small>{result.path} · Файлов — {count(result.files)}</small>
            <small>Проверено в {clock(new Date(result.stamp))}</small>
            {result.partial&&<p>Показана часть папки. Для полного анализа выберите подпапку.</p>}
            {!!result.skipped&&<p>Пропущено объектов — {count(result.skipped)}</p>}
            {result.total>0&&<div className="careSegments">{result.stats.map((s,i)=><i key={i} style={{flex:s.bytes,background:hues[i]}}/>)}</div>}
            {result.stats.map((s,i)=>s.count>0&&<div key={i} className="careStat"><i style={{background:hues[i]}}/>{parts[i]} · {count(s.count)}<span>{bytes(s.bytes)}</span></div>)}
          </section><p>Сумма размеров файлов может отличаться от занятого места на диске. Облачные файлы без локальной копии, системные объекты и ссылки пропускаются.</p>
          {result.large.length>0&&<><h3>Самые большие файлы · {result.large.length}</h3><section>{result.large.map((file,index)=>
            <div className="prefLine" key={file.name}><button className="prefRow careItem" onClick={()=>show({file,index})}>
            <span>{file.name.split('\\').at(-1)}</span><b>{bytes(file.bytes)}</b><ChevronRight size={17}/></button></div>)}</section></>}
        </>}
      </>:<p>Локальные диски не найдены.</p>}
      <section><button className="prefRow" data-recycle="" onClick={()=>system('recycle')}><Trash2 size={20}/>Корзина · Мои файлы<ChevronRight size={18}/></button>
      <button className="prefRow" onClick={()=>system('storage')}>Параметры хранилища Windows<ArrowUpRight size={18}/></button></section>
    </>}
  </div>;
}
