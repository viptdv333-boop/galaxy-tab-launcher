const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const create=require('./electron/dex-keys.cjs');
const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dex-keys-')),'keys.json');
let active=new Map(),actions=[],time=1000,ready=true;
const occupied=['Super+Enter','Super+A','Super+S','Super+Shift+F'];
const keys={
 register(key,fn){
  if(occupied.includes(key)||active.has(key))return false;
  active.set(key,fn);return true;
 },
 unregister(key){assert(active.delete(key))}
};
const options={file,allowed:true,ready:()=>ready,keys,run:action=>actions.push(action),report:()=>{},now:()=>time};
(async()=>{
 const overlay=create({...options,allowed:false});overlay.start();assert(!active.size);overlay.stop();
 const live=create(options);live.start(6);
 assert.equal(active.size,6);assert.equal(live.status().rows.find(r=>r.action==='search').key,null);
 assert(active.has('Super+Shift+Enter')&&active.has('Super+Shift+A'));
 const home=active.get('Super+Shift+Enter');
 ready=false;home();await Promise.resolve();assert(!actions.length);
 ready=true;home();home();time+=330;home();active.get('Super+Tab')();await Promise.resolve();
 assert.deepEqual(actions,['home','home','recent']);
 live.set(false);home();await Promise.resolve();assert.equal(actions.length,3);assert.equal(active.size,0);live.stop();
 const again=create(options);again.start(6);assert.equal(active.size,0);assert(!again.status().enabled);
 assert.equal(again.set(4),null);
 assert(again.set(true).enabled);assert.equal(active.size,6);again.stop();assert(!active.size);
 occupied.push('Super+Shift+Enter','Super+Shift+A');
 const retained=create(options);retained.set(true);
 assert(active.has('Ctrl+Alt+Home')&&active.has('Ctrl+Alt+PageUp'));
 active.get('Ctrl+Alt+Home')();active.get('Ctrl+Alt+PageUp')();await Promise.resolve();
 assert.deepEqual(actions.slice(-2),['home','quick']);retained.stop();assert(!active.size);
 console.log('OK: Android only, fallback, occupied keys, repeat, disabled, persistence, release');
})().catch(e=>{console.error(e);process.exitCode=1});
