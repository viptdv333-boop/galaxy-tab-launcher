import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowUpRight,Cast,Check,ChevronLeft,RefreshCw,Wifi,WifiOff} from 'lucide-react';
import './second-screen.css';

const api=window.androidShell;
const states={
  Connected:['Подключено','Изображение с другого устройства передаётся на этот экран.'],
  ConnectionPending:['Запрос на подключение','Подтвердите подключение в окне приёмника, если вы узнали устройство.'],
  Listening:['Ожидание подключения','На другом компьютере нажмите Win + K и выберите этот ПК.'],
  DisabledByPolicy:['Приём запрещён','Приём изображения отключён администратором Windows.'],
  TemporarilyDisabled:['Приём временно недоступен','Завершите текущую трансляцию и повторите попытку.']
};
const failed=['Статус недоступен','Не удалось проверить приём изображения. Обновите статус или откройте параметры Windows.'];
function describe(data,wifi){
  if(!data)return data===undefined?['Проверка подключения…','']:failed;
  if(data.installing)return ['Установка…','Дождитесь, пока Windows добавит беспроводной дисплей.'];
  if(states[data.listen])return states[data.listen];
  if(data.last==='restart')return ['Нужна перезагрузка','Перезагрузите компьютер, чтобы завершить установку.'];
  if(wifi===false)return ['Wi-Fi выключен','Включите Wi-Fi для беспроводного подключения.','wifi'];
  if(data.wifi==='MiracastNotSupported')return ['Miracast недоступен','Проверьте подключение и драйвер адаптера Wi-Fi.'];
  if(!['MiracastSupported','MiracastSupportNotOptimized'].includes(data.wifi))return failed;
  if(data.installed===false)return data.last==='done'?['Компонент установлен','Обновите список или проверьте компонент в Windows.']:
    ['Требуется компонент Windows','Добавьте «Беспроводной дисплей», чтобы использовать этот ПК как второй экран.','install'];
  if(!data.registered||data.listen!=='NotListening')return failed;
  return ['Приём выключен','Откройте приёмник и оставьте его на экране до подключения другого компьютера.','launch'];
}
function Setup({back,start}){
  const ref=useRef();
  useLayoutEffect(()=>{const node=ref.current;node.showModal();return ()=>node.close()},[]);
  return <dialog className="receiverDialog" ref={ref} aria-labelledby="receiverTitle" onCancel={e=>{e.preventDefault();back()}}>
    <strong id="receiverTitle">Добавить беспроводной дисплей?</strong>
    <p>Windows может скачать системный компонент через интернет и запросит права администратора.</p>
    <p>Приём изображения включается отдельно. Компьютер автоматически не перезагрузится.</p>
    <footer><button onClick={back}>Отмена</button><button data-install onClick={start}>Установить</button></footer>
  </dialog>;
}
function Diagram({status}){
  return <svg className="receiverDiagram" viewBox="0 0 230 78" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="14" width="78" height="48" rx="4"/><path d="M3 66h90l-4 3H7Z"/>
    <rect x="144" y="11" width="82" height="57" rx="7"/><path d="M177 63h16"/>
    <g className="receiverGlow" stroke="none"><rect x="14" y="19" width="68" height="38" rx="1"/><rect x="149" y="16" width="72" height="42" rx="2"/></g>
    <path d="M15 51l14-14 9 9 12-12 16 17M152 52l14-14 9 9 12-12 16 17" strokeWidth="1.8"/>
    {status==='Connected'?<path d="M105 41l7 7 14-17"/>:<path d="M104 40h22l-7-7m7 7-7 7"/>}
  </svg>;
}
export default function SecondScreen({back,question,ask,system,values,change,busy}){
  const [data,set]=useState(),[message,note]=useState(''),[waiting,mark]=useState(false);
  const live=useRef(false),pending=useRef(false),timer=useRef(),seq=useRef(0);
  const read=async()=>{
    if(!live.current||document.hidden||pending.current)return;
    clearTimeout(timer.current);
    const version=++seq.current;
    const state=await api.projection('read').catch(()=>null);
    if(!live.current||version!==seq.current)return;
    set(state);
    if(state?.installing||state?.installed&&state.listen!=='DisabledByPolicy'){
      timer.current=setTimeout(()=>{if(document.hasFocus())read()},state.installing?3000:6000);
    }
  };
  useEffect(()=>{
    live.current=true;
    const off=api.listen(e=>{if(e?.devicesChanged)read()});
    window.addEventListener('focus',read);document.addEventListener('visibilitychange',read);
    return ()=>{live.current=false;off?.();clearTimeout(timer.current);window.removeEventListener('focus',read);document.removeEventListener('visibilitychange',read)};
  },[]);
  useEffect(()=>{read()},[values.wifi]);
  const run=async action=>{
    if(pending.current)return;
    ask(null);note('');pending.current=true;mark(true);seq.current++;
    const result=await api.projection(action).catch(()=>null);
    pending.current=false;
    if(!live.current)return;
    if(!result?.opened&&!result?.installing)note('Не удалось выполнить действие. Проверьте параметры Windows.');
    mark(false);read();
  };
  const [title,hint,action]=describe(data,values.wifi==null?null:!!values.wifi);
  const support=data?.wifi==='MiracastSupported'?'Поддерживается':data?.wifi==='MiracastSupportNotOptimized'?'Возможны ограничения':data?.wifi==='MiracastNotSupported'?'Не поддерживается':'Нет данных';
  const failure=message||({error:'Не удалось установить компонент. Проверьте доступ к обновлениям Windows.',cancel:'Установка отменена.'}[data?.last]);
  const WifiIcon=values.wifi?Wifi:WifiOff;
  return <div className="receiverPage">
    <header><button aria-label="Назад" onClick={back}><ChevronLeft/></button>Второй экран
      <button aria-label="Обновить статус" disabled={waiting} onClick={()=>{note('');read()}}><RefreshCw size={18}/></button></header>
    <section className="receiverHero">
      <Diagram status={data?.listen}/>
      <strong role="status">{waiting?'Подождите…':title}</strong>
      <p>{hint}</p>
      {action&&<button data-receive={action} disabled={waiting||busy.wifi} onClick={()=>{
        if(action==='wifi')change('wifi',1);
        else if(action==='install')ask({install:true});
        else run('launch');
      }}>{action==='wifi'?'Включить Wi-Fi':action==='install'?'Добавить компонент':'Открыть приёмник'}</button>}
      {data?.installing&&<progress aria-label="Установка компонента"/>}
      {failure&&<p role="alert">{failure}</p>}
    </section>
    {data&&<section className="receiverDetails">
      <div>Имя ПК<small dir="auto">{data.name}</small></div>
      <div><WifiIcon size={17}/>Miracast<small>{support}</small></div>
      <div>Беспроводной дисплей<small>{data.installed===true?<><Check size={15}/>Установлен</>:data.installed===false?'Не установлен':'Нет данных'}</small></div>
    </section>}
    <section>
      <button className="prefRow" onClick={()=>system('secondDisplay')} data-send><Cast size={19}/><span>Передать изображение<small>На другой экран · Win + K</small></span><ArrowUpRight size={17}/></button>
      <button className="prefRow" onClick={()=>system('project')} data-project>Проецирование на этот компьютер<ArrowUpRight size={17}/></button>
      {data?.installed!==true&&<button className="prefRow" onClick={()=>system('optionalFeatures')} data-features>Дополнительные компоненты Windows<ArrowUpRight size={17}/></button>}
    </section>
    {question?.install&&action==='install'&&<Setup back={back} start={()=>run('install')}/>}
  </div>;
}
