const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const guard=require('./electron/guard-requests.cjs');
const dock=require('./electron/dock-delivery.cjs');
function child(){
  const c=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough()});
  c.stdin.unref=c.stdout.unref=()=>{};
  c.lines=[];c.stdin.on('data',line=>c.lines.push(line.toString()));
  guard.attach(c,()=>{});
  return c;
}
(async()=>{
  let sent=0;
  const web=()=>({send(){sent++},isDestroyed:()=>false});
  const a=web(),b=web();
  const pins=Array.from({length:10},(_,i)=>({id:i,active:false,icon:'x'.repeat(16000)}));
  for(let i=0;i<1000;i++)for(const w of [a,b])dock.deliver(w,pins.map(p=>({...p})));
  assert.equal(sent,2);dock.reset(a);dock.deliver(a,pins);assert.equal(sent,3);
  dock.deliver(b,[{...pins[0],active:true},...pins.slice(1)]);assert.equal(sent,4);
  const one=child();
  const calls=Array.from({length:1000},()=>guard.read('list',()=>false));
  assert.equal(one.lines.length,1);one.stdout.write('reply 1 [1]\n');
  for(const result of await Promise.all(calls))assert.deepEqual(result,[1]);
  const stale=guard.read('state',()=>false);
  const two=child();const fresh=guard.read('state',()=>false);
  one.emit('exit');one.stdout.write('reply 3 false\n');
  assert.equal(await stale,false);assert.equal(guard.read('state',()=>false),fresh);
  two.stdout.write('reply 3 true\n');assert.equal(await fresh,true);
  two.stdin.write=()=>{throw Error('closed')};assert.equal(await guard.read('state',()=>42),42);
  const three=child();
  const burst=Array.from({length:100},(_,i)=>guard.read('test'+i,()=>false));
  assert.equal(three.lines.length,64);three.stdout.emit('error',Error('broken pipe'));
  assert((await Promise.all(burst)).every(x=>x===false));
  console.log('OK 2000 dock deliveries reduced to 2, 1000 list reads to 1, bounded queue and broken pipes');
})().catch(e=>{console.error(e);process.exitCode=1});
