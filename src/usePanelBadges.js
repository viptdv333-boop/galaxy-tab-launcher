import {useEffect,useState} from 'react';
import {useNoticePrefs} from './Inbox';
import {useQuiet} from './useQuiet';
import {visibleDuringQuiet} from './quiet.mjs';

export function usePanelBadges(initial){
  const prefs=useNoticePrefs(),quiet=useQuiet();
  const [live,setLive]=useState(null);
  useEffect(()=>window.androidShell?.listen(data=>{
    if(Array.isArray(data?.panelBadges))setLive(data.panelBadges);
  }),[]);
  useEffect(()=>{document.documentElement.dataset.badges=prefs.badges},[prefs.badges]);
  const counts=new Map();
  if(prefs.badges==='off')return counts;
  for(const row of live??initial??[]){
    const key=row.appKey;
    if(key&&!prefs.hidden.includes(key)&&visibleDuringQuiet(quiet,'badges',row))
      counts.set(key,(counts.get(key)||0)+row.count);
  }
  return counts;
}
