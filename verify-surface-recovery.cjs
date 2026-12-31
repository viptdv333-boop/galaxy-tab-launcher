const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {surfaceRecovery}=require('./electron/surface-recovery.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(load=()=>{},verify=()=>true){
  const win=new EventEmitter();win.webContents=new EventEmitter();win.isDestroyed=()=>false;
  let time=0,seq=0;const timers=new Map();
  const set=(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id};
  const clear=id=>timers.delete(id);
  const state={win,timers,loads:0,failures:0,
    crash(){win.webContents.emit('render-process-gone',{}, {reason:'crashed'})},
    advance(ms){time+=ms},
    fire(ms){for(const [id,t] of [...timers])if(t.ms===ms){timers.delete(id);t.fn()}}
  };
  state.stop=surfaceRecovery(win,{load:()=>{state.loads++;return load()},verify,
    fail:()=>state.failures++,log(){},now:()=>time,set,clear}).dispose;
  return state;
}
(async()=>{
  const a=setup();
  a.win.emit('unresponsive');a.win.webContents.emit('responsive');a.fire(20000);
  await tick();assert.equal(a.loads,0);
  a.crash();await tick();assert.equal(a.loads,1);assert.equal(a.timers.size,0);
  a.win.webContents.emit('unresponsive');a.win.emit('unresponsive');
  assert.equal(a.timers.size,1);a.fire(20000);await tick();assert.equal(a.loads,2);
  a.advance(61000);a.crash();await tick();assert.equal(a.loads,3);
  a.crash();a.crash();await tick();assert.equal(a.failures,1);assert.equal(a.timers.size,0);
  const b=setup(undefined,()=>false);
  b.crash();await tick();b.win.webContents.emit('did-finish-load');b.fire(250);await tick();
  b.fire(15000);assert.equal(b.failures,1);assert.equal(b.timers.size,0);
  let reject;
  const c=setup(()=>new Promise((_,r)=>{reject=r}));
  c.crash();await tick();c.win.webContents=null;c.win.emit('closed');reject(Error('closed'));await tick();
  assert.equal(c.failures,0);assert.equal(c.timers.size,0);
  const d=setup(()=>Promise.reject(Error('missing')));
  d.crash();await tick();assert.equal(d.loads,2);assert.equal(d.failures,1);
  let ready=false;
  const e=setup(undefined,()=>ready);
  e.crash();await tick();ready=true;e.fire(250);await tick();
  assert.equal(e.failures,0);assert.equal(e.timers.size,0);e.stop();
  console.log('OK renderer recovery, delayed mount, empty UI, close, retry cap and timeout');
})().catch(e=>{console.error(e);process.exitCode=1});
