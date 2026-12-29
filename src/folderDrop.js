// A quick drop still extracts a shortcut beside an occupied slot. Only a
// steady hold over the same icon may turn it into a new folder.
function center(tile,x,y){
  const rect=tile.getBoundingClientRect();
  return Math.abs(x-rect.left-rect.width/2)<rect.width*.22&&
    y>=rect.top&&y<rect.bottom;
}
export function clearJoin(s){
  const p=s?.joinCandidate;
  if(!p)return;
  clearTimeout(p.timer);
  p.tile.removeAttribute('data-folder-join');
  s.joinCandidate=null;
}
export function hoverJoin(s,tile,e,active){
  const id=tile?.dataset.app;
  const allowed=id&&s.out&&!s.turn&&!s.toHome&&id!==s.item&&!id.startsWith('folder:')&&
    !s.from.picked?.includes(id)&&center(tile,e.clientX,e.clientY);
  const p=s.joinCandidate;
  if(allowed&&p?.tile===tile&&p.id===id){
    p.x=e.clientX;p.y=e.clientY;return;
  }
  clearJoin(s);
  if(!allowed)return;
  const next=s.joinCandidate={tile,id,x:e.clientX,y:e.clientY};
  next.timer=setTimeout(()=>{
    if(active.current!==s||s.joinCandidate!==next||s.turn||s.toHome||!tile.isConnected||
       tile.dataset.app!==id||!center(tile,next.x,next.y)||
       document.elementFromPoint(next.x,next.y)?.closest('.tile')!==tile)return;
    tile.removeAttribute('data-insert');
    tile.setAttribute('data-folder-join','');
    next.ready=true;
  },350);
}
export function releasedJoin(s,tile,e){
  const p=s.joinCandidate;
  return p?.ready&&p.tile===tile&&tile.isConnected&&tile.dataset.app===p.id&&
    center(tile,e.clientX,e.clientY)?p.id:null;
}
