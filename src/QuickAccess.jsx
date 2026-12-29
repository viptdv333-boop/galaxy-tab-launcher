import {useEffect,useRef,useState} from 'react';
import {SquareStack,AudioLines,Pointer} from 'lucide-react';

export const accessTools=[
  ['touchMarks','Показывать касания',Pointer,'contact'],
  ['stickyKeys','Залипание клавиш',SquareStack,'sticky'],
  ['toggleTone','Звук клавиш блокировки',AudioLines,'toggle']
];
const fields=new Map(accessTools.map(([key,,,field])=>[key,field]));
const remembered='tablet.access.contact';
export function useQuickAccess(keys,notify){
  const active=keys.some(k=>fields.has(k));
  const [values,update]=useState(null),[pending,setPending]=useState('');
  const saving=useRef(false),seq=useRef(0),visible=useRef(false);
  const request=patch=>window.androidShell.preferences('accessOptions',patch).catch(()=>null);
  const read=async()=>{
    if(saving.current||document.hidden)return;
    const token=++seq.current;
    const result=await request({op:'read'});
    if(seq.current===token)update(result?.status==='ready'?result:null);
  };
  useEffect(()=>{
    if(!active)return;
    visible.current=true;read();
    window.addEventListener('focus',read);
    document.addEventListener('visibilitychange',read);
    return ()=>{
      visible.current=false;seq.current++;
      window.removeEventListener('focus',read);
      document.removeEventListener('visibilitychange',read);
    };
  },[active]);
  const toggle=async key=>{
    if(saving.current)return;
    const field=fields.get(key);
    saving.current=true;setPending(key);
    const token=++seq.current;
    try{
      const data=values||await request({op:'read'});
      if(token!==seq.current)return;
      const before=data?.[field];
      if(!Number.isInteger(before)||before<0){
        notify(before===-1?'Недоступно в Windows':'Не удалось прочитать параметры Windows');
        return;
      }
      const after=before?0:field==='contact'&&localStorage.getItem(remembered)==='2'?2:1;
      const result=await request({op:'set',field,before,after});
      if(field==='contact'&&before&&result?.status==='ready'&&result.contact===0)
        localStorage.setItem(remembered,String(before));
      if(token!==seq.current)return;
      update(Number.isInteger(result?.[field])?result:null);
      if(result?.status!=='ready'||result[field]!==after)
        notify(result?.status==='stale'?'Параметр изменился в Windows. Проверьте новое значение.':'Windows не подтвердила изменение');
    }finally{
      saving.current=false;setPending('');
      if(token!==seq.current&&visible.current)read();
    }
  };
  return {has:key=>fields.has(key),pending,toggle,on:key=>{
    const value=values?.[fields.get(key)];
    return value>=0?value>0:undefined;
  }};
}
