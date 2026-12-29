import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import MyFiles from './MyFiles';
import FloatingNotices from './FloatingNotices';
import TouchKeyboard,{AppKeyboard} from './TouchKeyboard';
import Preferences from './Preferences';
import Snip from './Snip';
import './styles.css';
import './panels.css';
import './organize.css';
import './tasks.css';
import './inbox.css';
import './quick-tools.css';
import './media.css';
import './edge.css';
import './editor.css';
import {PaletteSync} from './Palette.jsx';
import './palette.css';
import './typography.css';

import {setClock} from './clock.mjs';
window.androidShell?.onClockFormat?.(setClock);

import {receiveTiming} from './touchTiming.mjs';
import {useLocale,translate} from './locale.mjs';
window.androidShell?.onTouchTiming?.(receiveTiming);

function LocalizedApp(){
  const locale=useLocale();
  React.useLayoutEffect(()=>{
    const title={'#preferences':'Настройки','#files':'Мои файлы','#snip':'Снимок экрана'}[location.hash];
    if(title)document.title=translate(title);
  },[locale]);
  return <>
    <PaletteSync/>
    {location.hash==='#files'?<MyFiles/>:location.hash==='#smart-notices'?<FloatingNotices/>:location.hash==='#external-keys'?<AppKeyboard/>:location.hash==='#snip'?<Snip/>:location.hash==='#preferences'?<Preferences/>:<App/>}
    {!['#bar','#external-keys','#smart-notices'].includes(location.hash)&&<TouchKeyboard/>}
  </>;
}
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LocalizedApp/>
  </React.StrictMode>,
);
