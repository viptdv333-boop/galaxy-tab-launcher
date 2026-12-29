import React,{useRef,useState,useLayoutEffect} from 'react';
const sizes=[3,4,5,6], step=48;
function Drum({label,value,pick}){
  const ref=useRef(null),timer=useRef();
  const sync=()=>pick(3+Math.max(0,Math.min(3,Math.round(ref.current.scrollTop/step))));
  useLayoutEffect(()=>{
    const el=ref.current;
    el.scrollTop=(value-3)*step;
    return ()=>clearTimeout(timer.current);
  },[]);
  const select=n=>{
    clearTimeout(timer.current);
    pick(n);
    ref.current.scrollTop=(n-3)*step;
  };
  return <div className="wheelBox">
    <span>{label}</span>
    <div className="drum" ref={ref} role="spinbutton" tabIndex={0} aria-label={label}
      aria-valuemin={3} aria-valuemax={6} aria-valuenow={value}
      onKeyDown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();select(Math.min(6,Math.max(3,value+(e.key==='ArrowUp'?-1:1))));
      }}}
      onScroll={()=>{clearTimeout(timer.current);timer.current=setTimeout(sync,85);}}>
      {sizes.map(n=><button key={n} tabIndex={-1} aria-pressed={n===value} onClick={()=>select(n)}>{n}</button>)}
    </div>
  </div>;
}
export const grids={home:'Сетка рабочего стола',drawer:'Сетка приложений',folder:'Сетка папок'};
function FolderGridPicker({prefs,change,back}){
  const [cols,select]=useState(prefs.folderCols);
  return <section className="personal glass gridPick" role="dialog" aria-label={grids.folder}>
    <header><strong>{grids.folder}</strong></header>
    <div className="folderSamples" role="radiogroup" aria-label="Значки на странице">
      {[3,4].map(n=><button key={n} role="radio" aria-checked={cols===n} onClick={()=>select(n)}>
        <span className="sample" aria-hidden="true" style={{gridTemplateColumns:'repeat('+n+',1fr)',gridTemplateRows:'repeat(4,1fr)'}}>
          {Array.from({length:n*4},(_,i)=><span key={i}><i/></span>)}
        </span>
        <b>{n} × 4</b>
      </button>)}
    </div>
    <footer><button onClick={back}>Отмена</button><button onClick={()=>{change({folderCols:cols});back()}}>Применить</button></footer>
  </section>;
}
export function GridPicker(props){
  return props.area==='folder'?<FolderGridPicker {...props}/>:<ScreenGridPicker {...props}/>;
}
function ScreenGridPicker({area,prefs,change,back}){
  const cols=area+'Cols',rows=area+'Rows';
  const [w,width]=useState(prefs[cols]),[h,height]=useState(prefs[rows]);
  const root=useRef();
  return <section ref={root} className="personal glass gridPick" role="dialog" aria-label={grids[area]}>
    <header><strong>{grids[area]}</strong></header>
    <p className="gridMode">{prefs.orientation==='portrait'?'Книжная':'Альбомная'} ориентация</p>
    <div className="sample" style={{gridTemplateColumns:'repeat('+w+',minmax(0,1fr))',gridTemplateRows:'repeat('+h+',minmax(0,1fr))'}}>
      {Array.from({length:w*h},(_,i)=><span key={i}><i/></span>)}
    </div>
    <div className="drums">
      <Drum label="Ширина" value={w} pick={width}/><span>×</span>
      <Drum label="Длина" value={h} pick={height}/>
    </div>
    <footer><button onClick={back}>Отмена</button><button onClick={()=>{
      const values=Array.from(root.current.querySelectorAll('.drum'),el=>3+Math.max(0,Math.min(3,Math.round(el.scrollTop/step))));
      change({[cols]:values[0],[rows]:values[1]});back();
    }}>Применить</button></footer>
  </section>;
}
