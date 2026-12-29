import {useEffect,useRef,useState} from 'react';
import {useNoticeStretch} from './useNoticeStretch';
import {zoneAt} from './dropZone.mjs';
import {suppressRelease} from './usePanelSwipe';

const send=message=>window.androidShell.notifications(message).catch(()=>null);
function point(s){
  const {width,height,x:left,y:top}=s.area;
  const x=s.x-left,y=s.y-top;
  const cancel=Math.hypot(s.x-s.startX,s.y-s.startY)<20;
  return {zone:cancel?'cancel':zoneAt(x,y,width,height),x,y,height,splitAxis:s.splitAxis,item:{...s.item,id:s.item.appKey}};
}
export default function useNoticeLift({close,error,manage}){
  const stretch=useNoticeStretch();
  const current=useRef(),[preview,draw]=useState(null);
  const cancel=()=>{
    const s=current.current;
    if(!s)return;
    current.current=null;
    if(s.ready)send({action:'cancel-lift',token:s.item.token});
    s.card.removeAttribute('data-lifted');draw(null);
  };
  useEffect(()=>{
    const guard=e=>{
      if(!current.current)return;
      if(e.touches.length!==1){cancel();return}
      // Until a hold has fired the list keeps its normal momentum scrolling.
      if(e.cancelable)e.preventDefault();
    };
    const back=e=>{
      if(current.current){e.preventDefault();e.stopImmediatePropagation();cancel()}
    };
    window.addEventListener('touchmove',guard,{passive:false});
    window.addEventListener('touchstart',guard,{passive:true});
    window.addEventListener('shade-back',back,true);
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('touchmove',guard);
      window.removeEventListener('touchstart',guard);
      window.removeEventListener('shade-back',back,true);
      window.removeEventListener('blur',cancel);
      cancel();
    };
  },[]);
  const arm=(item,card,start)=>{
    cancel();suppressRelease();
    current.current={item,card,startX:start.sx,startY:start.sy};
    card.setAttribute('data-lifted','');
  };
  const move=(e,end=false)=>{
    const s=current.current;
    if(!s)return;
    s.x=e.screenX;s.y=e.screenY;
    if(!s.ready&&!end&&Math.hypot(s.x-s.startX,s.y-s.startY)>15){
      s.ready=send({action:'lift',token:s.item.token}).then(res=>{
        if(current.current!==s)return;
        if(res?.status!=='ok'||!res.area){cancel();error('Не удалось начать перемещение');return}
        s.area=res.area;s.splitAxis=res.splitAxis;
        draw(point(s));
      });
    }else if(s.area)draw(point(s));
  };
  const release=async e=>{
    const s=current.current;
    if(!s)return;
    if(!s.ready){cancel();manage(s.item);return}
    move(e,true);
    await s.ready;
    if(current.current!==s)return;
    const {zone,x,y}=point(s);
    if(zone==='cancel'){cancel();return}
    current.current=null;s.card.removeAttribute('data-lifted');draw(null);
    const result=await send({action:'drop',token:s.item.token,x,y});
    if(!s.card.isConnected)return;
    if(result?.status!=='ok')error('Не удалось разместить приложение');
    else if(!result.picker&&location.hash!=='#shade')close();
  };
  return {current,arm,move,release,cancel,preview,stretch};
}
