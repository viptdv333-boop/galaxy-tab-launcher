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
