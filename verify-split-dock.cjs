const assert=require('node:assert/strict');
let shown=false,timer;
const win={isVisible:()=>shown,isMinimized:()=>false,isDestroyed:()=>false,isAlwaysOnTop:()=>true,
  moveTop(){},showInactive(){shown=true},hide(){shown=false}};
const bar=require('./electron/dock-visibility.cjs')(win,{schedule:f=>timer=f,cancel:f=>{if(timer===f)timer=null}});
function tick(){const job=timer;timer=null;job()}
bar.sync(true);assert(shown);
bar.sync(false,true);assert(!shown&&!timer);
bar.reveal();assert(shown&&timer);
bar.sync(false);assert(shown);
tick();assert(!shown);
bar.sync(true);assert(shown&&!timer);
bar.retain('keyboard',true);
bar.sync(false,true);assert(shown&&!timer);
bar.retain('keyboard',false);assert(shown&&timer);
// A fresh app transition dismisses the previous touch. A normal sync
// within the app preserves the current contact.
bar.contact(true);bar.sync(false,true);assert(!shown&&!timer);
bar.contact(false);assert(!shown&&!timer);
bar.reveal();bar.contact(true);bar.sync(false);assert(shown&&timer);
bar.contact(false);tick();assert(!shown);
bar.sync(true);assert(shown);
console.log('OK split dock hide, temporary reveal, keyboard, touch, restore pinned');
