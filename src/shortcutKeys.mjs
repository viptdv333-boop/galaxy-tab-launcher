// Work only inside the visible grid. The two neighbours in the carousel
// contain duplicate buttons, and may still be moving during a key repeat.
export function shortcutGrid(folder,drawer){
  const scope=folder?'.folderCover .folderGrid[aria-hidden="false"]':
    drawer?'.catalog .appPages .slide[aria-hidden="false"], .catalog .alphaGrid':
    '.homePages > .track > .slide[aria-hidden="false"] main.desktop';
  const root=document.querySelector(scope);
  return root?[...root.querySelectorAll('button[data-app]:not(:disabled)')]
    .filter(el=>!el.closest('[inert]')&&el.getClientRects().length):[];
}

export function focusShortcut(el){
  if(!el)return;
  el.focus({preventScroll:true});
  if(el.closest('.alphaGrid'))el.scrollIntoView({block:'nearest',inline:'nearest'});
}

export function moveShortcutFocus(items,key,turn){
  const index=items.indexOf(document.activeElement);
  const sign=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
  if(index<0){
    if(items.length)focusShortcut(items[sign===1?0:items.length-1]);
    else turn(sign);
    return;
  }
  if(key==='ArrowRight'||key==='ArrowLeft'){
    const next=items[index+sign];
    if(next)focusShortcut(next);
    else turn(sign);
    return;
  }
  // Nearest occupied row, then nearest column. Empty slots, labels and
  // different tile sizes must not change the current page unexpectedly.
  const center=el=>{
    const r=el.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,h:r.height};
  };
  const from=center(items[index]);
  let best=null,row=Infinity,dx=Infinity;
  for(const el of items){
    const to=center(el),dy=sign*(to.y-from.y),distance=Math.abs(to.x-from.x);
    const margin=Math.min(from.h,to.h)*.45;
    if(dy<=margin)continue;
    if(dy<row-margin||Math.abs(dy-row)<=margin&&distance<dx){
      row=dy;dx=distance;best=el;
    }
  }
  if(best)focusShortcut(best);
}
