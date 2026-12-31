const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const wait=require('node:timers/promises').setTimeout;
const watch=require('./electron/notice-events.cjs');
(async()=>{
 let time=0,count=0,proc,starts=0;
 const events=watch(()=>{
   starts++;
   proc=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough()});
   return proc;
 },()=>count++,()=>time);
 events.start();events.start();assert.equal(starts,1);
 proc.stdout.write('ready-poll\n');proc.stdout.write('changed\nchanged\n');
 await wait(180);assert.equal(count,1);
 proc.stdout.write('changed\n');events.stop();assert(proc.stdin.writableEnded);
 const prior=proc;events.start();prior.emit('close');prior.stdout.write('changed\n');
 await wait(180);assert.equal(count,1);assert.equal(starts,2);
 proc.emit('error',new Error('offline'));
 events.start();assert.equal(starts,2);
 time+=60000;events.start();assert.equal(starts,3);
 proc.stdout.write('ready\n');await wait(180);assert.equal(count,2);
 events.stop();
 console.log('OK: one listener, burst coalescing, suspend, obsolete process ignored, delayed retry');
})().catch(e=>{console.error(e);process.exitCode=1});
