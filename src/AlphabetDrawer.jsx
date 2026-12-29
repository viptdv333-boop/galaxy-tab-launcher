import React,{useLayoutEffect,useRef,useImperativeHandle} from 'react';

// The grid and long-press drag share a pointer stream. Keep the scroll offset
// in the DOM so scrolling hundreds of icons does not render React every frame.
export default function AlphabetDrawer({controller,items,columns,rows,tile}){
  const grid=useRef(null),rail=useRef(null),knob=useRef(null),letter=useRef(null);
  const frame=useRef(0),drift=useRef(0),grip=useRef(null);
  const stop=()=>{
    const active=!!frame.current;
    cancelAnimationFrame(frame.current);frame.current=0;drift.current=0;
    return active;
  };
  const metrics=()=>{
    const el=grid.current;
    const span=el.scrollHeight-el.clientHeight,total=Math.ceil(items.length/columns);
    return {el,span,step:el.scrollHeight/Math.max(1,total)};
  };
  const update=()=>{
    const {el,span,step}=metrics();
    const track=rail.current;
    track.hidden=span<=1;
    if(track.hidden)return;
    const fraction=el.scrollTop/span,travel=Math.max(0,track.clientHeight-knob.current.offsetHeight);
    knob.current.style.transform='translateY('+Math.round(travel*fraction)+'px)';
    const row=Math.floor((el.scrollTop+1)/step);
    const initial=items[Math.min(items.length-1,row*columns)]?.name.trim().charAt(0).toLocaleUpperCase('ru');
    const text=/\p{L}/u.test(initial||'')?initial:'#';
    if(letter.current.textContent!==text)letter.current.textContent=text;
    track.setAttribute('aria-valuenow',Math.round(fraction*100));
    track.setAttribute('aria-valuetext',text+' · '+Math.round(fraction*100)+'%');
  };
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(update);
    observer.observe(grid.current);
    update();
    return ()=>{observer.disconnect();stop()};
  },[items,columns,rows]);
  const play=(el,velocity,decay)=>{
    let time=performance.now(),top=el.scrollTop;
    const tick=now=>{
      const dt=Math.max(0,Math.min(40,now-time));time=now;
      top+=velocity*dt;
      el.scrollTop=top;
      if(decay)velocity*=Math.exp(-dt/210);
      if(top<=0||top>=el.scrollHeight-el.clientHeight||Math.abs(velocity)<.045){stop();return}
      frame.current=requestAnimationFrame(tick);
    };
    frame.current=requestAnimationFrame(tick);
  };
  useImperativeHandle(controller,()=>({
    begin(e){
      const interrupted=stop();
      return {top:grid.current.scrollTop,start:e.clientY,x:e.clientX,y:e.clientY,time:e.timeStamp,velocity:0,interrupted};
    },
    move(p,e){
      const delta=e.clientY-p.y;
      const dt=Math.max(5,e.timeStamp-p.time);
      p.velocity=.38*p.velocity-.62*delta/dt;
      p.y=e.clientY;p.time=e.timeStamp;
      grid.current.scrollTop=p.top+p.start-e.clientY;
    },
    release(p,e){
      const delta=e.clientY-p.start;
      if(!p.interrupted&&p.top<=1&&delta>76&&delta>Math.abs(e.clientX-p.x)*1.35)return true;
      if(e.timeStamp-p.time<95&&Math.abs(p.velocity)>.12&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        play(grid.current,Math.max(-3.6,Math.min(3.6,p.velocity)),true);
      }
      return false;
    },
    hover(e){
      const el=grid.current,b=el.getBoundingClientRect();
      const y=e.clientY;
      const speed=e.clientX<b.left||e.clientX>b.right||y<b.top-12||y>b.bottom+12?0:
        y<b.top+34?-.35:y>b.bottom-34 ? .35 : 0;
      if(speed===drift.current)return;
      stop();drift.current=speed;
      if(speed)play(el,speed,false);
    },
    reveal(i){
      stop();
      grid.current.children[i]?.scrollIntoView({block:'nearest',inline:'nearest'});
    },
    stop
  }));
  function slide(e){
    if(grip.current?.id!==e.pointerId)return;
    const el=grid.current,b=rail.current.getBoundingClientRect();
    const f=(e.clientY-b.top-grip.current.offset)/Math.max(1,b.height-knob.current.offsetHeight);
    el.scrollTop=(el.scrollHeight-el.clientHeight)*Math.max(0,Math.min(1,f));
    update();
  }
  function end(){grip.current=null;delete rail.current.dataset.sliding}
  return <div className="appPages alphaPages" onWheel={stop}>
    <div aria-hidden="false" className="alphaWindow">
      <div id="alphabetList" className="grid alphaGrid" ref={grid} onScroll={update}>{items.map(tile)}</div>
    </div>
    <div className="alphaRail" role="scrollbar" aria-label="Быстрая прокрутка по алфавиту" tabIndex={0}
      ref={rail} aria-controls="alphabetList" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100"
      onPointerDown={e=>{
        if(grip.current||e.button!==0)return;
        stop();e.currentTarget.setPointerCapture(e.pointerId);
        const b=knob.current.getBoundingClientRect();
        grip.current={id:e.pointerId,offset:e.clientY>=b.top&&e.clientY<=b.bottom?e.clientY-b.top:b.height/2};
        rail.current.dataset.sliding='true';slide(e);
      }} onPointerMove={slide} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onKeyDown={e=>{
        const {el,step,span}=metrics();
        const pos={ArrowUp:el.scrollTop-step,ArrowDown:el.scrollTop+step,Home:0,End:span,PageDown:el.scrollTop+el.clientHeight,PageUp:el.scrollTop-el.clientHeight};
        if(!Object.hasOwn(pos,e.key))return;
        e.preventDefault();stop();el.scrollTop=pos[e.key];
      }}>
      <div ref={knob}><b ref={letter} aria-hidden="true"/></div>
    </div>
  </div>
}
