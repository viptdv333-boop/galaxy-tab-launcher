import {useEffect,useLayoutEffect,useState,useRef} from 'react';
const api=window.androidShell;
const saved=()=>localStorage.getItem('tablet.theme')==='light'?'light':'dark';
export function useTheme(notify){
  const [theme,set]=useState(saved),revision=useRef(0);
  useLayoutEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
  useEffect(()=>{
    let live=true;
    const initial=revision.current;
    const receive=value=>{
      if(!live||!['dark','light'].includes(value))return;
      revision.current++;set(value);
      if(saved()!==value)localStorage.setItem('tablet.theme',value);
    };
    const sync=e=>{if(e.key==='tablet.theme')receive(saved())};
    const stop=api?.listen(data=>receive(data?.theme));
    window.addEventListener('storage',sync);
    api?.getTheme?.(saved()).then(value=>{if(initial===revision.current)receive(value)}).catch(()=>{});
    return ()=>{live=false;stop?.();window.removeEventListener('storage',sync)};
  },[]);
  const choose=async(value,system=true)=>{
    revision.current++;set(value);localStorage.setItem('tablet.theme',value);
    if(system&&api?.setTheme&&!await api.setTheme(value).catch(()=>false))
      notify('Тема лаунчера изменена. Windows не применила тему.');
  };
  return [theme,choose];
}
