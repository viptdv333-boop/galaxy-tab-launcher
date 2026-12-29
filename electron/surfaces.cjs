// Run only inside our own local renderers. No titles, user data or thumbnails.
function inspectSurface(role){
  const shown=node=>{
    if(!node||node.disabled||!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
    const r=node.getBoundingClientRect();
    if(r.width<1||r.height<1)return false;
    const x=r.left+r.width/2,y=r.top+r.height/2;
    if(x<0||y<0||x>=innerWidth||y>=innerHeight)return false;
    return node.contains(document.elementFromPoint(x,y));
  };
  const dimensions=innerWidth+'x'+innerHeight;
  if(role==='desktop'){
    const root=document.querySelector('#root>.screen');
    return {ok:shown(root)&&!!root.querySelector('.status')&&!!root.querySelector('.homePages,.overlay'),dimensions};
  }
  const nav=Array.from(document.querySelectorAll('.bar .navigation button'));
  const count=nav.filter(shown).length;
  const handle=nav.find(n=>n.hasAttribute('data-gesture-handle'));
  const shot=nav.find(n=>n.dataset.dockTap==='shot');
  const valid=handle?nav.length===2&&handle.clientWidth>=90&&handle.clientHeight>=36:
    nav.length===4&&['recent','home','back'].every(key=>nav.some(n=>n.dataset.nav===key));
  return {ok:valid&&!!shot&&count===nav.length&&shown(document.querySelector('.bar .shortcuts button')),gestures:!!handle,count,dimensions};
}
async function checkWindow(win,role){
  if(!win||win.isDestroyed()||!win.isVisible()||win.isMinimized())return null;
  return win.webContents.executeJavaScript('('+inspectSurface.toString()+')('+JSON.stringify(role)+')');
}
async function check(desktop,panel,gestures=false){
  const [home,bar]=await Promise.all([checkWindow(desktop,'desktop'),checkWindow(panel,'bar')]);
  if(!home?.ok||!bar?.ok||bar.gestures!==gestures)return null;
  return 'screen '+home.dimensions+' dock '+bar.dimensions+' navigation '+(gestures?'gestures 2/2':bar.count+'/4');
}
module.exports={check,inspectSurface};
