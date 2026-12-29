import {formatLocale} from './locale-format.mjs';
import React,{useEffect,useLayoutEffect,useMemo,useState,useRef} from 'react';
import {ArrowUpRight,ChevronLeft,ChevronRight,RefreshCw,BatteryCharging,BatteryMedium,BatteryLow,Check,PlugZap,Leaf} from 'lucide-react';
import {energyTrace,duration} from './energyTrace.mjs';
import './energy.css';
const api=window.androidShell;
const invoke=(...args)=>api.energy(...args).catch(()=>null);
const labels={screenAC:'Тайм-аут экрана',screenDC:'Тайм-аут экрана',sleepAC:'Спящий режим',sleepDC:'Спящий режим',threshold:'Включать автоматически'};
const context=field=>field.endsWith('AC')?'От сети':'От батареи';
const fmt=(k,v)=>k!=='threshold'?duration(v):v===0?'Никогда':v+'%';
const time=(ms,days=false)=>new Date(ms).toLocaleString(formatLocale(),{hour:'2-digit',minute:'2-digit',...(days?{day:'numeric',month:'short'}:{})});
const runtime=ms=>ms<=0?'0 мин':ms<60000?'Меньше минуты':duration(60*Math.floor(ms/60000));

function Usage({report}){
  const [hours,period]=useState(24),[cursor,pick]=useState(null);
  const view=useMemo(()=>energyTrace(report,hours),[report,hours]);
  const {start,now,segments,points}=view;
  const x=t=>300*(t-start)/(now-start),y=p=>104-p;
  const selected=cursor==null?null:points[Math.min(cursor,points.length-1)];
  function select(e){
    const bounds=e.currentTarget.getBoundingClientRect();
    const at=start+(now-start)*(e.clientX-bounds.left)/bounds.width;
    pick(points.reduce((i,p,j)=>Math.abs(p.time-at)<Math.abs(points[i].time-at)?j:i,0));
  }
  return <section className="energyHistory">
    <div className="energyPeriod">{[24,72].map(v=><button key={v} aria-pressed={v===hours} onClick={()=>{period(v);pick(null)}}>{v===24?'24 часа':'3 дня'}</button>)}</div>
    {report===undefined?<p>Загрузка истории…</p>:!points.length?<p>Windows пока не предоставила историю заряда.</p>:<>
      <div className="energyPoint">{selected?time(selected.time,true)+' · '+Math.round(selected.level)+'%':<><i/>От батареи<i/>От сети</>}</div>
      <div className="energyPlot">
        <svg viewBox="0 0 300 108" preserveAspectRatio="none" aria-label="Заряд батареи" role="slider" tabIndex={0}
          aria-valuemin={0} aria-valuemax={points.length-1} aria-valuenow={cursor??points.length-1}
          aria-valuetext={time((selected||points.at(-1)).time,true)+' · '+Math.round((selected||points.at(-1)).level)+'%'}
          onKeyDown={e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();pick(Math.max(0,Math.min(points.length-1,(cursor??points.length-1)+(e.key==='ArrowRight'?1:-1))))}}}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);select(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))select(e)}}>
          {[4,54,104].map(n=><path key={n} d={'M0 '+n+'h300'} stroke="var(--line)"/>)}
          {segments.map(({part,ac},i)=>{
            const line=part.map(p=>x(p.time)+','+y(p.level)).join(' ');
            return <g key={i} color={ac?'var(--charging)':'var(--highlight)'}>
              <polygon points={x(part[0].time)+',104 '+line+' '+x(part.at(-1).time)+',104'} fill="currentColor" opacity=".12"/>
              <polyline points={line} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2.2"/>
            </g>;
          })}
          {points.map((p,i)=><circle key={i} cx={x(p.time)} cy={y(p.level)} r="1.6" fill={p.ac?'var(--charging)':'var(--highlight)'}/>)}
          {selected&&<g><path d={'M'+x(selected.time)+' 0v108'} stroke="currentColor"/><circle cx={x(selected.time)} cy={y(selected.level)} r="4" fill="currentColor"/></g>}
        </svg>
        <div><span>100%</span><span>50%</span><span>0%</span></div>
      </div>
      <div className="energyTicks">{[0,1,2,3].map(i=><span key={i}>{i===3?'Сейчас':hours===24?time(start+i*(now-start)/3):new Date(start+i*(now-start)/3).toLocaleDateString(formatLocale(),{day:'numeric',month:'short'})}</span>)}</div>
      <dl>{[['Активная работа',view.awake],['В режиме ожидания',view.standby],['Без питания от сети',view.unplugged]].map(([title,ms])=>
        <div key={title}><dt>{title}</dt><dd>{runtime(ms)}</dd></div>)}</dl>
    </>}
  </section>;
}
export function EnergyPage({detail,back,tell,system,question,ask,scroll}){
  const [data,set]=useState(),[report,trace]=useState(),[busy,wait]=useState(false);
  const alive=useRef(false),writing=useRef(false),seq=useRef(0),top=useRef(0);
  const field=question?.energy;
  const battery=detail==='battery',screen=detail==='screenTimeout';
  async function read(){
    if(writing.current)return;
    const n=++seq.current,result=await invoke('read');
    if(n===seq.current&&alive.current)set(result?.values?result:null);
  }
  useEffect(()=>{
    alive.current=true;
    const refresh=()=>{if(!document.hidden)read()};
    read();const timer=setInterval(refresh,20000);
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    return ()=>{alive.current=false;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
  },[]);
  useEffect(()=>{
    if(!battery||!data?.present)return;
    let live=true;
    const load=()=>{if(!document.hidden)invoke('history').then(result=>{if(live)trace(result)})};
    load();const t=setInterval(load,300000);document.addEventListener('visibilitychange',load);
    return ()=>{live=false;clearInterval(t);document.removeEventListener('visibilitychange',load)};
  },[battery,data?.present]);
  useLayoutEffect(()=>{
    if(!scroll.current)return;
    scroll.current.scrollTop=field?0:top.current;
    if(field)scroll.current.querySelector('[aria-checked=true]')?.scrollIntoView({block:'center'});
  },[field]);
  async function apply(k,v){
    if(writing.current)return;
    const saver=k==='saver';
    if(!saver&&v===question.previous){ask(null);return}
    writing.current=true;wait(true);seq.current++;
    const result=await (saver?invoke('saver',v):invoke('set',k,v,question.plan,question.previous));
    writing.current=false;
    if(!alive.current)return;
    wait(false);
    if(!saver)ask(null);
    if(saver){
      if(result?.status!=='ready'||result.value!==v)tell('Проверьте энергосбережение в параметрах Windows.');
      if(typeof result?.value==='boolean')set(prev=>({...prev,saving:result.value}));
      else read();
    }else{
      if(result?.status!=='ok')tell(result?.status==='stale'?'Параметры изменились. Выберите время ещё раз.':result?.status==='restore'?'Проверьте схему питания в Windows.':'Windows не подтвердила изменение.');
      if(result?.values)set(result);else read();
    }
  }
  const heading=field?labels[field]:screen?'Тайм-аут экрана':battery?'Батарея':'Энергосбережение';
  const header=<header><button onClick={back} aria-label="Назад"><ChevronLeft/></button>{heading}
    {!field&&<button disabled={busy} aria-label="Обновить" onClick={read}><RefreshCw size={19}/></button>}</header>;
  const advanced=<section><button className="prefRow" onClick={()=>system(detail==='saver'?'saver':'battery')}>Дополнительные параметры Windows<ArrowUpRight size={18}/></button></section>;
  if(!data)return <>{header}<p>{data===null?'Не удалось прочитать параметры питания.':'Загрузка…'}</p>{advanced}</>;
  const {level,present,values,ac,charging,saving,remaining}=data;
  const Icon=!present?PlugZap:charging?BatteryCharging:level!=null&&level<20?BatteryLow:BatteryMedium;
  function row(key){
    const value=values[key];
    if(value==null)return null;
    return <div className="prefLine" key={key}><button className="prefRow" data-energy={key} disabled={busy}
      onClick={()=>{top.current=scroll.current.scrollTop;ask({energy:key,plan:data.plan,previous:value})}}>
      <span>{screen?context(key):labels[key]}<small>{fmt(key,value)}</small></span><ChevronRight size={17}/></button></div>;
  }
  if(field){
    const options=[...new Set([...(field==='threshold'?data.levels:data.seconds),question.previous])].sort((a,b)=>a===0?1:b===0?-1:a-b);
    return <div className="energyPage">{header}
      <h3>{field==='threshold'?'Уровень заряда':context(field)}</h3>
      <section role="radiogroup" aria-label={heading}>{options.map(v=><div className="prefLine" key={v}>
        <button className="prefRow" role="radio" aria-checked={v===question.previous} disabled={busy} data-seconds={v} onClick={()=>apply(field,v)}>
          {fmt(field,v)}{v===question.previous&&<Check size={19}/>}</button></div>)}</section></div>;
  }
  return <div className="energyPage">{header}
    {battery&&<section className="energyStatus"><Icon size={42}/><div><strong>{level!=null?level+'%':present?'Батарея':'Питание от сети'}</strong>
      {present&&<small>{charging?'Идёт зарядка':ac?'Подключено питание':ac===false?'Питание от батареи':'Источник питания неизвестен'}
        {!!remaining&&' · Осталось около '+runtime(remaining*1000)}</small>}</div></section>}
    {!screen&&<section>
      {typeof saving==='boolean'&&<div className="prefLine">
        <button className="prefRow savingLabel" disabled={busy} onClick={()=>apply('saver',!saving)}><Leaf size={20}/>Энергосбережение</button>
        <button role="switch" aria-label="Энергосбережение" aria-checked={saving} disabled={busy} onClick={()=>apply('saver',!saving)}><i/></button>
      </div>}
      {present&&row('threshold')}
    </section>}
    {screen?<section>{present&&row('screenDC')}{row('screenAC')}</section>:battery&&<>
      {present&&<><h3>Расход заряда</h3><Usage report={report}/></>}
      {(present?['DC','AC']:['AC']).map(type=><React.Fragment key={type}><h3>{context(type)}</h3>
        <section>{row('screen'+type)}{row('sleep'+type)}</section></React.Fragment>)}
    </>}
    {advanced}
  </div>;
}
