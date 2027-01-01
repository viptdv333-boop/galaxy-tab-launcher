import assert from 'node:assert/strict';
import {createPageWheel} from './src/pageWheel.mjs';
const wheel=createPageWheel();
const event=y=>({deltaX:0,deltaY:y,deltaMode:0});
let turns=[];
for(let t=0;t<3000;t+=16){const d=wheel(event(65*Math.exp(-t/900)),t);if(d)turns.push(d)}
assert.deepEqual(turns,[1]);
assert.equal(wheel(event(-50),3500),-1);
const slow=createPageWheel();
assert.equal(slow(event(10),0),0);
assert.equal(slow(event(10),16),0);
assert.equal(slow(event(20),32),1);
assert.equal(slow(event(100),48),0);
assert.equal(slow(event(50),500),1);
console.log('OK: inertia, separate gestures, accumulated small deltas');
const stroke=(wheel,t,sign=1)=>[48,24,14,10,6,3,2,1].map((x,i)=>wheel(event(x*sign),t+i*12)).filter(Boolean);
const fast=createPageWheel();
for(let n=0;n<12;n++)assert.deepEqual(stroke(fast,n*270),[1]);
const tail=createPageWheel();
assert.deepEqual(stroke(tail,0),[1]);
for(let t=100;t<300;t+=15)assert.equal(tail(event(1),t),0);
assert.deepEqual(stroke(tail,300),[1]);
for(let t=400;t<585;t+=14)assert.equal(tail(event(1),t),0);
assert.deepEqual(stroke(tail,590,-1),[-1]);
assert.equal(tail({...event(120),ctrlKey:true},900),0);
console.log('OK: back-to-back gestures, renewed motion, reversal and pinch');

// Two real horizontal strokes. Windows combined ~12 samples into each
// unusually large delta during the second stroke's inertial tail.
const batches=createPageWheel();
const trace=[[0,1],[10,37],[17,42],[23,32],[35,45],[41,54],[47,50],[53,48],[59,45],
 [65,26],[77,27],[84,12],[89,10],[95,1],[102,27],[108,25]];
for(let t=114;t<390;t+=6)trace.push([t,Math.max(3,Math.round(25*Math.exp(-(t-114)/120)))]);
trace.push([392,7],[399,84],[411,115],[417,126],[424,119],[429,137],[435,140],
 [447,95],[453,40],[466,1],[471,76],[478,62],[483,43],[489,26]);
for(let t=496;t<=544;t+=6)trace.push([t,22]);
trace.push([617,254]);
for(let t=623;t<=1550;t+=6)trace.push([t,Math.round(20-(t-623)/84)]);
trace.push([1624,106],[1629,9],[1635,8]);
const steps=trace.filter(([t,d])=>batches({deltaX:-d,deltaY:0,deltaMode:0},t)).map(([t])=>t);
assert.deepEqual(steps,[10,411]);
// Electron can deliver these same deltas at a fixed display cadence.
for(const frame of [6,8,12,16,17,20,32]){
  const paced=createPageWheel();
  const turns=trace.filter(([,d],i)=>paced(event(d),i*frame)).map(([t])=>t);
  assert.deepEqual(turns,[10,411]);
}
console.log('OK: two rapid strokes, batched inertial events do not turn additional pages');

const irregular=createPageWheel();
const uneven=[[0,1],[11,18],[17,16],[23,24],[30,21],[41,20],[47,22],[53,30],[59,27],
 [71,24],[78,37],[84,32],[90,31],[96,34],[108,30],[114,32],[120,40],[126,31],
 [138,29],[144,35],[151,29],[156,22],[162,28],[175,18],[181,16],[187,20],
 [199,18],[211,14],[218,24],[223,14],[229,16],[235,13],[247,10],[253,8]];
assert.deepEqual(uneven.filter(([t,d])=>irregular(event(d),t)).map(([t])=>t),[23]);
const stalled=createPageWheel();
assert.deepEqual(trace.filter(([t,d])=>stalled(event(d),t*2)).map(([t])=>t),[10,411]);
const mouse=createPageWheel();
assert.equal(mouse(event(100),0),1);
assert.equal(mouse(event(100),140),1);
console.log('OK: frame pacing, delayed events, separate wheel notches');
