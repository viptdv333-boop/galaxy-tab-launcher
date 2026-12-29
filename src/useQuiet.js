import {useEffect,useMemo,useState} from 'react';
import {normalize,activity,switchQuiet} from './quiet.mjs';
const storage='tablet.quiet';
function read(){
  try{return normalize(JSON.parse(localStorage.getItem(storage)))}catch{return normalize()}
}
export function useQuiet(){
  const [focus,setFocus]=useState(null);
  useEffect(()=>window.androidShell?.onFocusMode?.(setFocus),[]);
  const [prefs,update]=useState(read),[time,refresh]=useState(Date.now);
  const state=useMemo(()=>activity(prefs,time),[prefs,time]);
  useEffect(()=>{
    const sync=e=>{if(!e.key||e.key===storage){update(read());refresh(Date.now())}};
    window.addEventListener('storage',sync);
    window.addEventListener(storage,sync);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener(storage,sync)};
  },[]);
  useEffect(()=>{
    if(!Number.isFinite(state.next))return;
    const tick=()=>refresh(Date.now());
    const timer=setTimeout(tick,Math.max(15,Math.min(60000,state.next-Date.now()+10)));
    window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
    return ()=>{clearTimeout(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick)};
  },[time,state.next]);
  function save(patch){
    try{
      localStorage.setItem(storage,JSON.stringify({...read(),...patch}));
      window.dispatchEvent(new Event(storage));return true;
    }catch{return false}
  }
  return {...state,prefs,focus,save,toggle:()=>save(switchQuiet(read()))};
}
