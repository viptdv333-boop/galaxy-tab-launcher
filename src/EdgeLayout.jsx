import React,{useRef,useState} from 'react';
import {ArrowRightLeft,RotateCcw,Plus} from 'lucide-react';
import {panes} from './recentSplits.mjs';
import {decodePair,pairKey,trioKey} from './appPairs.mjs';
import './edge-layout.css';

export function newLayout(original,origin){
  const previous=decodePair(original);
  return {original,origin,axis:previous?.axis||(innerWidth>innerHeight?'x':'y'),
    shape:previous?.shape||'row',portion:previous?.portion??500,cuts:previous?.cuts||[333,667]};
}
export function shortcutFor(keys,layout){
  if(keys.length===2)return pairKey(...keys,layout.axis,layout.portion);
  return trioKey(keys,layout.axis,layout.shape,layout.cuts);
}
const modes=[
  ['x','row','Рядом'],['y','row','Друг над другом'],
  ['x','first','Большое окно слева'],['x','last','Большое окно справа'],
  ['y','first','Большое окно сверху'],['y','last','Большое окно снизу']
];
const equal=shape=>shape==='row'?[333,667]:[500,500];

function Grip({i,area,layout,three,change}){
  const drag=useRef();
  const {axis,shape,cuts:[a,b],portion}=layout;
  const cross=three&&i===1&&shape!=='row';
  const x=(axis==='x')!==cross;
  const value=three?layout.cuts[i]:portion;
  const min=three&&shape==='row'?(i?a+100:100):three?100:220;
  const max=three&&shape==='row'?(i?900:b-100):three?900:780;
  const style={[x?'left':'top']:value/10+'%'};
  if(cross){
    const last=shape==='last';
    style[x?'top':'left']=(last?0:a/10)+'%';
    style[x?'height':'width']=(last?a/10:100-a/10)+'%';
  }
  const apply=(n,restore=false)=>{
    const size=restore?n:Math.max(min,Math.min(max,n));
    change(three?{cuts:layout.cuts.map((v,j)=>i===j?size:v)}:{portion:size});
  };
  const coord=e=>x?e.clientX:e.clientY;
  return <div className="layoutGrip" data-x={x} style={style} role="slider" tabIndex={0}
    aria-label={'Граница окон '+(i+1)} aria-orientation={x?'horizontal':'vertical'}
    aria-valuenow={value} aria-valuemin={Math.min(min,value)} aria-valuemax={Math.max(max,value)}
    aria-valuetext={Math.round(value/10)+'%'}
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,at:coord(e),value};
    }}
    onPointerMove={e=>{
      const s=drag.current;
      if(s?.id!==e.pointerId)return;
      const diff=coord(e)-s.at;
      if(Math.abs(diff)<3&&!s.moved)return;
      s.moved=true;
      apply(Math.round((s.value+1000*diff/(x?area.current.clientWidth:area.current.clientHeight))/10)*10);
    }}
    onPointerUp={()=>{drag.current=null}}
    onPointerCancel={()=>{if(drag.current)apply(drag.current.value,true);drag.current=null}}
    onLostPointerCapture={()=>{drag.current=null}}
    onKeyDown={e=>{
      if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return;
      e.preventDefault();apply(value+(['ArrowRight','ArrowDown'].includes(e.key)?50:-50));
    }}><i/><span>{Math.round(value/10)}%</span></div>;
}
export default function EdgeLayout({keys,choose,layout,setLayout,entry,Icon,remove}){
  const area=useRef(),drag=useRef(),[over,target]=useState(null);
  const three=keys.length===3;
  const browser=keys.length===1&&entry(keys[0])?.multiInstance?entry(keys[0]):null;
  const copies=keys.length===2?[...new Set(keys)].map(entry).filter(a=>a?.multiInstance):[];
  const change=patch=>setLayout(prev=>({...prev,...patch}));
  const {axis,portion,cuts}=layout,shape=three?layout.shape:'row';
  const boxes=panes({axis,shape,cuts:three?cuts:[portion]});
  function finish(e){
    const s=drag.current;
    if(s?.id!==e.pointerId)return;
    target(null);drag.current=null;
    if(!s.moved){if(Math.hypot(e.clientX-s.x,e.clientY-s.y)<8)remove(keys[s.index],s.index);return;}
    const dest=slot(e);
    if(dest!=null&&dest!==s.index){
      const order=keys.slice();
      [order[s.index],order[dest]]=[order[dest],order[s.index]];
      choose(order);
    }
  }
  function slot(e){
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-pane]');
    if(hit&&area.current.contains(hit)&&keys[+hit.dataset.pane])return Number(hit.dataset.pane);
    return null;
  }
  return <div className="edgeLayout" role="group" aria-label="Расположение окон">
    <div ref={area} className="layoutArea">
      {boxes.map((style,i)=>{
        const id=keys[i],app=id&&entry(id);
        if(!id&&browser)return <button key="add-browser" data-pane={i} data-new-browser="" style={style}
          aria-label={'Второе окно · '+browser.name}
          onPointerDown={e=>{
            if(!e.isPrimary||e.button!==0)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
          }}
          onPointerUp={e=>{
            const start=drag.current;drag.current=null;
            if(start?.id===e.pointerId&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<8)choose([browser.id,browser.id]);
          }}
          onLostPointerCapture={()=>{drag.current=null}}
          onClick={e=>{if(!e.detail)choose([browser.id,browser.id])}}>
          <Plus size={18}/><small>Второе окно</small></button>;
        return <button key={i} data-pane={i} data-over={over===i||undefined} style={style}
          aria-label={id?'Убрать из группы '+app.name:'Выберите приложение '+(i+1)} disabled={!id}
          onPointerDown={e=>{
            if(e.button!==0||!e.isPrimary)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={id:e.pointerId,index:i,x:e.clientX,y:e.clientY};
          }}
          onPointerMove={e=>{
            const s=drag.current;
            if(s?.id!==e.pointerId)return;
            if(Math.hypot(e.clientX-s.x,e.clientY-s.y)>8)s.moved=true;
            if(s.moved)target(slot(e));
          }}
          onPointerUp={finish} onLostPointerCapture={()=>{drag.current=null;target(null)}}
          onClick={e=>{if(!e.detail)remove(id,i)}}
          onContextMenu={e=>e.preventDefault()}>
          {app?<Icon app={app}/>:<Plus size={20}/>}
        </button>
      })}
      {keys.length>=2&&boxes.slice(1).map((_,i)=><Grip key={i} {...{i,area,layout,three,change}}/>)}
    </div>
    <div className="layoutTools">
      <div>{modes.slice(0,three?6:2).map(([dir,form,name])=>
        <button key={name} aria-label={name} aria-pressed={axis===dir&&shape===form}
          onClick={()=>change({axis:dir,...(three&&shape!==form?{shape:form,cuts:equal(form)}:{})})}>
          <span>{panes({axis:dir,shape:form,cuts:three?equal(form):[500]}).map((box,i)=><i key={i} style={box}/>)}</span>
        </button>)}</div>
      {copies.length>0&&<div className="layoutCopies">{copies.map(app=>
        <button key={app.id} data-another-window={app.id} aria-label={'Ещё одно окно · '+app.name}
          title={'Ещё одно окно · '+app.name} onClick={()=>choose([...keys,app.id])}>
          <Icon app={app}/><Plus size={17}/></button>)}</div>}
      <div>
        <button aria-label="Поменять окна местами" disabled={keys.length<2} onClick={()=>choose([...keys.slice(1),keys[0]])}><ArrowRightLeft size={20}/></button>
        <button aria-label="Сбросить размеры окон" disabled={keys.length<2} onClick={()=>change(three?{cuts:equal(shape)}:{portion:500})}><RotateCcw size={19}/></button>
      </div>
    </div>
  </div>;
}
