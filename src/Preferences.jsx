import {translate} from './locale.mjs';
import {Accounts,Updates} from './SystemPages';
import {Privacy,privacyRoute} from './Privacy';
import {AccessOptions} from './AccessOptions';
import {hasDetail} from './settingsRoutes.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {Search,ChevronLeft,X,UserRound,Settings,ChevronRight,Check} from 'lucide-react';
import {pages,normal,matchSettings,localPage} from './settingsIndex';
import {dismissKeys,KeyboardSettings} from './TouchKeyboard';
import {RadioPage} from './PanelTools';
import {typography,applyText} from './typography.mjs';
import FocusMode from './FocusMode';
import ToastOptions from './ToastOptions';
import NoticeArchive from './NoticeArchive.jsx';
import FontSettings from './FontSettings.jsx';
import DarkSchedule from './DarkSchedule.jsx';
import {useTheme} from './useTheme';
import {useControls,useRadioStatus} from './useControls';
import {AppBrowser} from './AppBrowser';
import {DeviceCare,DeviceOverview} from './DeviceCare';
import {ScreenshotSettings} from './ScreenshotSettings';
import {TaskbarSettings} from './TaskbarSettings';
import {EnergyPage} from './EnergyPage';
import {AudioSettings} from './AudioSettings';
import {InputSettings} from './InputSettings';
import './device-hub.css';
import {DeviceHub} from './DeviceHub';
import {NetworkUsage} from './NetworkUsage';
import {PointerSettings} from './PointerSettings';
import {ConnectionSettings} from './ConnectionSettings';
import {useQuickState} from './QuickState';
import {VpnPage} from './VpnPage';
import {KeyGuide} from './KeyGuide';
import {Displays} from './Displays';
import {TouchTiming} from './TouchTiming.jsx';
import {Motions} from './Motions';
import {feedbackDelay} from './touchTiming.mjs';
import './preferences.css';

const api=window.androidShell;
const HistoryKey=({title,...rest})=><button aria-label={title} {...rest}/>;
import {clock as historyClock,is24,subscribeClock} from './clock.mjs';
import EyeComfort from './EyeComfort.jsx';
import SecondScreen from './SecondScreen.jsx';
import DateTime from './DateTime.jsx';
import LanguageSettings from './LanguageSettings.jsx';
const useNarrow=()=>matchMedia('(max-width: 599px)').matches;
export default function Preferences(){
  React.useSyncExternalStore(subscribeClock,is24);
  const [active,setActive]=useState('links'),[small,narrow]=useState(useNarrow),[inPage,inside]=useState(false);
  const [detail,show]=useState(''),[question,ask]=useState(null),[query,search]=useState('');
  const [account,name]=useState(''),[caption,custom]=useState(false),[note,tell]=useState('');
  const [type,setType]=useState(typography);
  React.useLayoutEffect(()=>applyText(type),[type]);
  const [theme,choose]=useTheme(tell);
  const input=useRef(),scroll=useRef(),displayBack=useRef();
  const system=async key=>{
    if(!await api.openSettings(key).catch(()=>false))tell('Не удалось открыть параметры Windows');
  };
  const {values,busy,change}=useControls(system,tell);
  const {network,accessory,ssid}=useRadioStatus(values,!detail&&['links','devices'].includes(active)&&(!small||inPage));
  const [toastSource,sender]=useState('');
  const [parentPage,setParent]=useState('');
  const hubPosition=useRef(0);
  const previousDevice=useRef(null);
  const leaveDetail=()=>{
    if(previousDevice.current){
      ask(previousDevice.current);previousDevice.current=null;show('bluetooth');
    }else{show(parentPage);setParent('')}
  };
  const radioSettings=key=>{
    if(question?.device&&['sound','mouse','typing'].includes(key)){
      previousDevice.current=question;ask(null);show(key);return;
    }
    return system(key);
  };
  const askRadio=next=>{
    if(!next&&question?.hub){ask(null);leaveDetail()}
    else ask(next);
  };
  const connectionPage=detail==='airplane'||detail==='hotspot';
  const quick=useQuickState(active==='links'&&(!small||inPage)&&(!detail||connectionPage),show,detail,ask);
  const flipAirplane=async()=>{
    if(typeof quick.state?.airplane!=='boolean')return;
    tell('');await quick.switchSystem('airplane',system,()=>tell('Windows не подтвердила смену авиарежима'));
    window.dispatchEvent(new Event('radio-state-refresh'));
  };
  const page=pages.find(p=>p[0]===active);
  const needle=normal(query),results=matchSettings(query,translate);
  const go=id=>{
    previousDevice.current=null;
    setParent('');search('');show('');ask(null);setActive(id);inside(true);
    if(scroll.current)scroll.current.scrollTop=0;
  };
  const open=(key,id)=>{
    if(id)go(id);
    if(key==='devices')hubPosition.current=0;
    setParent(!id&&detail==='accessibility'?'accessibility':!id&&detail==='devices'?'devices':!id&&detail==='airplane'&&(key==='wifi'||key==='bluetooth')?'airplane':'');
    if(key==='notifications')sender('');
    if(hasDetail(key)){ask(null);show(key);return}
    if(key.startsWith('@'))return api.preferences(key.slice(1)).catch(()=>false).then(ok=>{
      if(!ok)tell('Не удалось открыть раздел. Попробуйте ещё раз.');
    });
    if(id&&['mute','theme','volume','brightness'].includes(key)){
      requestAnimationFrame(()=>{
        const target=scroll.current?.querySelector('[data-setting="'+key+'"]');
        target?.scrollIntoView({block:'center'});
        target?.animate([{backgroundColor:'#458af566'},{backgroundColor:'transparent'}],{duration:1350});
      });
      return;
    }
    return system(key);
  };
  const back=()=>{
    tell('');
    if(dismissKeys())return;
    if(['updates','updateHistory'].includes(detail)&&!window.dispatchEvent(new Event('updates-back',{cancelable:true})))return;
    if(privacyRoute(detail)&&!window.dispatchEvent(new Event('privacy-back',{cancelable:true})))return;
    if(detail==='date'&&!window.dispatchEvent(new Event('clock-back',{cancelable:true})))return;
    if(detail==='focus'&&!window.dispatchEvent(new Event('focus-mode-back',{cancelable:true})))return;
    if(detail==='notifications'&&!window.dispatchEvent(new Event('toast-options-back',{cancelable:true})))return;
    if(detail==='noticeHistory'&&!window.dispatchEvent(new Event('archive-back',{cancelable:true})))return;
    if((detail==='displays'||detail==='display'||detail==='orientation')&&displayBack.current?.())return;
    if(detail==='apps'&&question?.grants){ask({appId:question.appId});return}
    if(question?.device)askRadio(null);
    else if(question)ask(null);
    else if(query)search('');
    else if(detail)leaveDetail();
    else if(small&&inPage)inside(false);
    else api.closePreferences();
  };
  useEffect(()=>{
    document.title=translate('Настройки');
    api.preferences('account').then(value=>name(value||'Windows'));
    const resize=()=>narrow(useNarrow());
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{
    const onKey=e=>{
      if(e.key==='Escape'||e.key==='BrowserBack'){e.preventDefault();back()}
      if(e.ctrlKey&&e.code==='KeyF'){e.preventDefault();inside(false);requestAnimationFrame(()=>input.current?.focus())}
    };
    const stop=api.listen(data=>{if(data?.typography)setType(typography(data.typography));if(data==='back')back();if(data?.caption)custom(true);if(data?.findSetting){
      dismissKeys();
      const target=data.findSetting;
      if(typeof target?.toastSource==='string'){open('notifications','notices');sender(target.toastSource)}
      else if(typeof target.appId==='string'){open('apps','apps');ask({appId:target.appId})}
      else if(typeof target==='string')open(target,localPage(target));
    }});
    window.addEventListener('keydown',onKey);
    return ()=>{stop();window.removeEventListener('keydown',onKey)};
  });
  useEffect(()=>{if(note){const t=setTimeout(()=>tell(''),feedbackDelay(3600));return ()=>clearTimeout(t)}},[note]);
  function row([key,text]){
    if(key==='theme')return <div className="prefThemes" data-setting={key} key={key}>
      {['light','dark'].map(mode=><button key={mode} aria-pressed={theme===mode} onClick={()=>choose(mode)}>
        <span className={mode}><i/><i/><i/>{theme===mode&&<Check size={17}/>}</span>
        {mode==='light'?'Светлая':'Тёмная'}</button>)}
    </div>;
    if(['volume','brightness'].includes(key)){
      const target=key==='volume'?'sound':'display';
      if(values[key]==null)return <button data-setting={key} key={key} className="prefRow" onClick={()=>system(target)}>{text}<ChevronRight size={16}/></button>;
      return <label className="prefRange" data-setting={key} key={key}>{text}<span>{values[key]}%</span>
        <input aria-label={text} type="range" min="0" max="100" value={values[key]} onChange={e=>change(key,+e.target.value,100)}/>
      </label>;
    }
    if(key==='airplane'||key==='hotspot'){
      const value=quick.state?.[key],hot=key==='hotspot',known=typeof value==='boolean';
      const hint=!quick.state?'':!known?(hot&&quick.state.hotspotStatus==='offline'?'Нет подключения к интернету':'Проверить параметры'):
        hot&&value&&quick.state.clients!=null?'Подключено устройств · '+quick.state.clients:value?'Включено':'Выключено';
      return <div className="prefLine" data-setting={key} key={key}>
        <button data-pref={key} aria-label={text} className="prefRow" onClick={()=>{quick.clearError();open(key)}}>
          <span>{text}{hint&&<small>{hint}</small>}</span></button>
        {known&&<button role="switch" aria-label={text} aria-checked={value} disabled={quick.busy||!!quick.changing}
          onClick={hot?()=>quick.toggle():flipAirplane}><i/></button>}
      </div>;
    }
    const toggle=['wifi','bluetooth','mute'].includes(key),hasSwitch=toggle&&values[key]!=null;
    const hint=key==='wifi'&&values.wifi?network:key==='bluetooth'&&values.bluetooth?accessory:'';
    const flip=()=>change(key,+!values[key]);
    return <div className="prefLine" data-setting={key} key={key}>
      <button data-pref={key} aria-label={text} className="prefRow" onClick={()=>key==='mute'?(hasSwitch?flip():system('sound')):open(key)}
        disabled={key==='mute'&&busy[key]}><span>{text}{hint&&<small dir="auto">{hint}</small>}</span></button>
      {hasSwitch&&<button role="switch" aria-label={text} aria-checked={!!values[key]} disabled={busy[key]} onClick={flip}><i/></button>}
    </div>;
  }
  return <main className={'prefApp'+(small&&inPage?' reading':'')}>
    {caption&&<div className="prefCaption"><Settings size={16}/>Настройки<button aria-label="Закрыть" onClick={()=>api.closePreferences()}><X/></button></div>}
    <aside>
      <div className="prefScroll">
        {!needle?<><button className="prefWindows" onClick={()=>system('windowsNative')}>
          <span className="prefFlag"><i/><i/><i/><i/></span>Параметры Windows</button>
          <button className="prefAccount" onClick={()=>open('accounts','identity')}><span>{account}<small>Учётная запись Windows</small></span><UserRound/></button>
          {pages.map(([id,text,I,color])=><button key={id} data-page={id} aria-current={active===id?'page':undefined} onClick={()=>go(id)}>
            <i style={{backgroundColor:color}}><I size={16}/></i>{text}</button>)}</>:
          <>{results.length===0&&<p>Ничего не найдено</p>}{results.map(({id,key,text,title})=>
            <button key={key} className="prefMatch" onClick={()=>open(key,id)}><span>{text}<small>{title}</small></span></button>)}</>}
      </div>
      <div className="prefSearch"><Search size={17}/><input aria-label="Поиск настроек" ref={input} placeholder="Поиск" value={query}
        onChange={e=>{search(e.target.value);e.target.closest('aside').firstElementChild.scrollTop=0}}
        onKeyDown={e=>{if(e.key==='Enter'&&results.length)open(results[0].key,results[0].id)}}/>
        {query&&<button aria-label="Очистить поиск" onClick={()=>search('')}><X size={17}/></button>}
      </div>
    </aside>
    <article ref={scroll} className="quickSub" key={detail||active}>
      {detail==='uiLanguage'?<LanguageSettings {...{back,tell}}/>:detail==='accounts'?<Accounts {...{account,back,system}}/>:detail==='updates'||detail==='updateHistory'?<Updates key={detail} {...{detail,scroll,back,system}}/>:privacyRoute(detail)?<Privacy key={detail} {...{detail,back,system,scroll}}/>:detail==='accessibility'?<AccessOptions {...{back,open,system}}/>:detail==='focus'?<FocusMode {...{back,system,scroll,tell}}/>:detail==='notifications'?<ToastOptions key={toastSource} {...{toastSource,back,scroll,system,tell}}/>:detail==='nightLight'?<EyeComfort {...{back,question,ask,tell,system}}/>:detail==='project'?<SecondScreen {...{back,question,ask,system,values,change,busy}}/>:detail==='date'?<DateTime {...{back,question,ask,tell,system,scroll}}/>:detail==='devices'?<DeviceHub {...{back,open,question,ask,tell,system,scroll,values,hubPosition}}/>:detail==='network'?<NetworkUsage {...{back,question,ask,tell,system,scroll}}/>:detail==='typing'?<InputSettings {...{back,question,ask,tell,system,scroll}}/>:detail==='mouse'?<PointerSettings {...{back,question,ask,tell,system,scroll}}/>:connectionPage?<ConnectionSettings {...{detail,quick,question,ask,back,system,tell,flipAirplane,open,values}}/>:detail==='noticeHistory'?<div className="archiveSettings"><NoticeArchive standalone Key={HistoryKey} clock={historyClock} onLaunched={()=>show('')} back={back}/></div>:detail==='typography'?<FontSettings {...{type,setType,back,question,ask,tell,scroll}}/>:detail==='darkSchedule'?<DarkSchedule {...{back,question,ask,tell,system}}/>:detail==='motions'?<Motions {...{back,tell}}/>:detail==='holdDelay'||detail==='actionTime'?<TouchTiming {...{detail,back,question,ask,tell,scroll}}/>:detail==='screenshots'?<ScreenshotSettings {...{back,question,ask,tell,scroll}}/>:detail==='apps'?<AppBrowser {...{back,tell,system,question,ask,scroll}}/>:detail==='storage'||detail==='memory'?<DeviceCare {...{detail,back,tell,system,question,ask,scroll}}/>:detail==='taskbar'?<TaskbarSettings {...{back,question,ask,tell}}/>:['battery','saver','screenTimeout'].includes(detail)?<EnergyPage {...{detail,back,tell,system,question,ask,scroll}}/>:detail==='vpn'?<VpnPage {...{back,question,ask}} settings={system} full/>:['sound','soundMixer'].includes(detail)?<AudioSettings {...{detail,back,tell,system}}/>:detail==='shortcuts'?<KeyGuide back={back} tell={tell}/>:(detail==='displays'||detail==='display'||detail==='orientation')?<Displays key={detail} rotationOnly={detail==='orientation'} zoomOnly={detail==='display'} {...{back,displayBack,scroll,tell,system}}/>:detail==='keyboard'?<KeyboardSettings back={back} tell={tell}/>:detail?<RadioPage kind={detail} {...{values,busy,change,question}} ask={askRadio} back={leaveDetail} settings={radioSettings} onConnected={ssid}/>:
        <><header>{small&&<button aria-label="Назад" onClick={back}><ChevronLeft/></button>}{page[1]}</header>
          {active==='power'&&<DeviceOverview open={open}/>}
          {page[4].map((group,i)=><section key={i}>{group.map(row)}</section>)}
          {active==='links'&&<section className="prefMore"><div>Ищете что-то другое?</div>
            <button onClick={()=>go('devices')}>Подключенные устройства</button>
            <button onClick={()=>open('@multi')}>Многооконный режим</button>
            <button onClick={()=>system('windowsNative')}>Параметры Windows</button></section>}
        </>}
    </article>
    {note&&<output>{note}</output>}
  </main>;
}
