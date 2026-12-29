import React,{useState,useRef} from 'react';
import {Wifi,WifiLow,WifiHigh,LockKeyhole,Settings,ChevronRight,Plus,Eye,EyeOff,MapPin,Search} from 'lucide-react';
import './wifi.css';

const labels={wpa2:'WPA2-Personal',wpa3:'WPA3-Personal',open:'Открытая сеть',system:'Параметры Windows',
  RsnaPsk:'WPA2-Personal',Wpa3Sae:'WPA3-Personal',Rsna:'WPA2-Enterprise',Wpa3Enterprise:'WPA3-Enterprise',
  Open80211:'Открытая сеть',WpaPsk:'WPA-Personal',Owe:'Enhanced Open'};
const bytes=value=>new TextEncoder().encode(value).length;
const status=item=>item.connected?item.details?.internet===false?'Без доступа к Интернету':'Подключено':
  [item.saved!==false?'Сохранено':'',labels[item.security]].filter(Boolean).join(' · ');
function Signal({item}){
  const Icon=item.signal==null||item.signal>66?Wifi:item.signal<35?WifiLow:WifiHigh;
  return <i className="networkSignal"><Icon/>{item.security&&item.security!=='open'&&<LockKeyhole/>}</i>
}
function Details({item,settings}){
  const d=item.details||{};
  return <div className="wifiDetails">
    <section><Signal item={item}/><strong dir="auto">{item.name}</strong><small>{status(item)}</small></section>
    <dl>{[['Уровень сигнала',item.signal!=null&&item.signal+'%'],['Скорость соединения',d.speed>0&&d.speed+' Мбит/с'],
      ['Защита',labels[d.security]||labels[item.security]||d.security],['IP-адрес',d.address],
      ['Шлюз',d.gateway],['DNS',d.dns?.join(', ')]].map(([title,value])=>value?<div key={title}>
        <dt>{title}</dt><dd>{value}</dd></div>:null)}</dl>
    <button className="systemRadio" onClick={()=>settings('wifi')}><Settings/>Параметры сети в Windows</button>
  </div>;
}
function Add({item,radios,close,connect}){
  const manual=!!item.manual;
  const [name,setName]=useState(item.name||''),[adapter,select]=useState(item.adapter||radios[0]?.token);
  const [security,setSecurity]=useState(item.security||'wpa2'),[show,reveal]=useState(false);
  const [valid,check]=useState(null),[save,remember]=useState(false),[hidden,hide]=useState(false);
  const field=useRef(),secured=security!=='open';
  const ok=!!adapter&&!!name.trim()&&!/[\x00-\x1f\x7f]/.test(name)&&bytes(name)<=32&&(!secured||valid);
  function submit(e){
    e.preventDefault();
    if(!ok)return;
    const password=secured?field.current.value:'';
    if(field.current)field.current.value='';
    connect({source:manual?'manual':item.token,name,adapter,security,password,save,hidden});
  }
  return <form className="wifiAdd" onSubmit={submit} autoComplete="off">
    <strong dir="auto">{manual?'Добавить сеть':item.name}</strong>
    {manual?<><label>Имя сети<input aria-label="Имя сети" value={name} maxLength={32} autoCapitalize="none" spellCheck="false"
      onChange={e=>setName(e.target.value)} placeholder="Введите SSID"/></label>
      {bytes(name)>32&&<p role="alert">Имя сети должно занимать до 32 байт.</p>}
      {radios.length>1&&<label>Адаптер<select value={adapter} onChange={e=>select(e.target.value)}>{radios.map(r=><option key={r.token} value={r.token}>{r.name}</option>)}</select></label>}
      <label>Защита<select value={security} onChange={e=>{setSecurity(e.target.value);check(null);reveal(false)}}>
        {['wpa2','wpa3','open'].map(key=><option key={key} value={key}>{labels[key]}</option>)}
      </select></label></>:<p>{labels[security]}</p>}
    {secured?<label>Пароль<span className="passField"><input key={security} aria-label="Пароль сети" type={show?'text':'password'}
      ref={field} maxLength={63} autoCapitalize="none" spellCheck="false" autoComplete="new-password"
      onChange={e=>check(/^[ -~]{8,63}$/.test(e.target.value))} placeholder="От 8 до 63 символов"/>
      <button type="button" aria-label={show?'Скрыть пароль':'Показать пароль'} aria-pressed={show} onClick={()=>reveal(!show)}>{show?<EyeOff/>:<Eye/>}</button></span>
      {valid===false&&<small>Допустимы латинские буквы, цифры, пробел и знаки ASCII.</small>}</label>:
      <p role="alert">Открытая сеть без шифрования Wi-Fi.</p>}
    {manual&&<button type="button" className="radioToggle" role="switch" aria-checked={hidden} onClick={()=>hide(!hidden)}>Скрытая сеть<i/></button>}
    <button type="button" className="radioToggle" role="switch" aria-checked={save} onClick={()=>remember(!save)}>Автоподключение<i/></button>
    <p>Текущее соединение Wi-Fi может прерваться.</p>
    <footer><button type="button" onClick={close}>Отмена</button><button type="submit" disabled={!ok}>Подключить</button></footer>
  </form>
}
export default function WifiNetworks({data,ask,question,settings,scan,connect,pending}){
  const {items,radios=[],access}=data;
  const selected=question?.connected;
  const close=()=>ask(null);
  if(selected)return <Details item={question} settings={settings}/>;
  if(question?.manual||question?.saved===false)return <Add item={question} {...{radios,close,connect}}/>;
  if(question)return <div className="confirmWifi" role="alertdialog">
    <strong>Подключиться к «<bdi>{question.name}</bdi>»?</strong>
    <p>Текущее соединение Wi-Fi может прерваться.</p>
    <div><button onClick={close}>Отмена</button><button onClick={()=>connect()}>Подключить</button></div>
  </div>;
  const available=items.filter(n=>n.nearby&&!n.connected).sort((a,b)=>b.signal-a.signal);
  const active=items.filter(n=>n.connected),saved=items.filter(n=>!n.nearby&&!n.connected);
  const rows=group=><div className="radioRows wifiList">{group.map(item=>
    <button key={item.token||item.name} disabled={pending} aria-label={item.connected?'Сведения о текущей сети':undefined} aria-current={item.connected||undefined}
      onClick={()=>!item.connected&&!item.saved&&item.security==='system'?settings('wifi'):ask(item)}>
      <Signal item={item}/><span><strong dir="auto">{item.name}</strong><small>{status(item)}</small></span>
      {item.connected?<Settings/>:item.signal!=null?<small>{item.signal}%</small>:<ChevronRight/>}
    </button>)}</div>;
  if(!radios.length&&!access)return <><h3>Сохранённые сети</h3>{rows([...active,...saved])}</>;
  return <>
    {active.length>0&&<><h3>Текущая сеть</h3>{rows(active)}</>}
    {!!radios.length&&<><h3>Доступные сети</h3>
      {available.length>0&&rows(available)}
      {access==='denied'?<button className="networkHint" onClick={()=>settings('location')}><MapPin/>
        <span>Доступ к местоположению отключён<small>Чтобы увидеть сети поблизости, проверьте разрешение в Windows.</small></span><ChevronRight/></button>:
        access==='prompt'?<button className="networkHint" onClick={scan}><Search/><span>Найти сети поблизости<small>Windows может запросить доступ к местоположению.</small></span></button>:
        access==='failed'?<p role="status">Не удалось получить список сетей.</p>:!available.length&&<p>Других сетей поблизости не найдено</p>}
      <button className="systemRadio" onClick={()=>ask({manual:true})} disabled={pending}><Plus/>Добавить сеть</button></>}
    {saved.length>0&&<><h3>Сохранённые сети</h3>{rows(saved)}</>}
    {!radios.length&&<p>Адаптер Wi-Fi недоступен</p>}
  </>
}
