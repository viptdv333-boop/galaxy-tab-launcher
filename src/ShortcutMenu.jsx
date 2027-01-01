import React,{useLayoutEffect,useRef} from 'react';

// Measure the actual menu, including optional actions and notification previews.
// Position the tip over the icon, independent of where the finger hit the cell.
export default function ShortcutMenu({menu,children}){
  const ref=useRef(),tip=useRef();
  useLayoutEffect(()=>{
    const card=ref.current,arrow=tip.current,root=card.parentElement;
    function place(){
      const w=card.offsetWidth,h=card.offsetHeight,W=root.clientWidth,H=root.clientHeight;
      if(!w||!h||!W||!H)return;
      const box=menu.anchor||{left:menu.x-26,right:menu.x+26,top:menu.y-26,bottom:menu.y+26};
      const cx=(box.left+box.right)/2,cy=(box.top+box.bottom)/2;
      const clamp=(n,lo,hi)=>Math.round(Math.max(lo,Math.min(hi,n)));
      const gap=13,top=Math.max(8,Math.min(28,H-h-8));
      let x=clamp(cx-w/2,8,W-w-8),y=clamp(cy-h/2,top,H-h-8),a,b;
      if(box.top>=h+gap+top||H-box.bottom>=h+gap+8){
        const above=box.top>=h+gap+top;
        y=Math.round(above?box.top-gap-h:box.bottom+gap);
        a=clamp(cx,x+25,x+w-25);b=above?y+h:y;
      }else if(W-box.right>=w+gap+8||box.left>=w+gap+8){
        const right=W-box.right>=w+gap+8;
        x=Math.round(right?box.right+gap:box.left-gap-w);
        a=right?x:x+w;b=clamp(cy,y+25,y+h-25);
      }
      card.style.left=x+'px';card.style.top=y+'px';
      arrow.hidden=a==null||!menu.anchor;
      if(!arrow.hidden){
        arrow.style.left=a+'px';arrow.style.top=b+'px';
        arrow.dataset.edge=b===y?'top':b===y+h?'bottom':a===x?'left':'right';
      }
    }
    place();
    if(typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(place);
    observer.observe(card);observer.observe(root);
    return ()=>observer.disconnect();
  },[menu]);
  return <>
    <i ref={tip} className="shortcutTip" aria-hidden="true" hidden/>
    <div ref={ref} className="menu glass" role="menu" data-shortcut-list={menu.app&&!menu.placement||undefined}>{children}</div>
  </>;
}
