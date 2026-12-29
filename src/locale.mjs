import {useSyncExternalStore} from 'react';
import {extra} from './locale-extra.mjs';
import {core} from './locale-core.mjs';
import {setFormatLocale} from './locale-format.mjs';
const files=import.meta.glob('./locales/*.json',{eager:true,import:'default'});
export const languages=[['en','English'],['ru','Русский'],['fr','Français'],['de','Deutsch'],['zh','简体中文'],['it','Italiano'],['mn','Монгол'],['es','Español'],['tr','Türkçe']];
export const supported=code=>languages.some(([id])=>id===code);
export function resolveLocale(tags=[]){
  for(const tag of tags){const code=String(tag).toLowerCase().split(/[-_]/)[0];if(supported(code))return code;}
  return 'en';
}
let current=window.androidShell?'ru':resolveLocale(navigator.languages);
setFormatLocale(current);
const listeners=new Set();
export const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)};
export const snapshot=()=>current;
export const useLocale=()=>useSyncExternalStore(subscribe,snapshot,snapshot);
function receive(code){
  if(!supported(code)||code===current)return;
  current=code;setFormatLocale(code);document.documentElement.lang=code;for(const fn of listeners)fn();
}
window.androidShell?.onLocale?.(receive);
window.androidShell?.initialLocale?.().then(receive).catch(()=>{});
export async function selectLocale(code){
  if(!supported(code)&&code!=='system')return false;
  const ok=await window.androidShell?.setLocale?.(code);
  if(ok!==false&&code!=='system')receive(code);
  return ok!==false;
}
document.documentElement.lang=current;
export function translate(value){
  if(typeof value!=='string'||current==='ru')return value;
  const key=value.replace(/\s+/g,' ').trim(),map=files['./locales/'+current+'.json'];
  const translated=core(current,key)??extra(current,key)??map?.[key];
  if(!key||!translated)return value;
  const leading=value.match(/^\s*/)[0],trailing=value.match(/\s*$/)[0];
  return leading+translated+trailing;
}
export function localProps(type,props){
  if(typeof type!=='string'||!props||['script','style','code','pre'].includes(type)||props.contentEditable)return props;
  const next={...props};
  const child=x=>typeof x==='string'?translate(x):x;
  if(!['input','textarea'].includes(type)){
    if(Array.isArray(next.children))next.children=next.children.map(child);else if(typeof next.children==='string')next.children=child(next.children);
  }
  for(const key of ['title','aria-label','placeholder','alt'])if(typeof next[key]==='string')next[key]=translate(next[key]);
  return next;
}
