// Time values in milliseconds. Each contact snapshots its own threshold.
export const holdChoices=[300,500,1000,1500];
export const feedbackChoices=[0,10000,30000,60000,120000];
export const timingDefaults={hold:500,custom:500,feedback:0};
export const customTime=n=>Number.isInteger(n)&&n>=200&&n<=5000&&n%10===0;
export function validTiming(value){
  return value&&customTime(value.custom)&&(holdChoices.includes(value.hold)||value.hold==='custom')&&feedbackChoices.includes(value.feedback);
}
let current=timingDefaults;
export function receiveTiming(value){
  if(validTiming(value))current=value;
}
export function holdDelay(){
  return current.hold==='custom'?current.custom:current.hold;
}
// Preserve the small lead-in for a deliberate drag on preset timings.
// A measured duration is literal, including when the user starts moving.
export function liftDelay(lead=80){
  return current.hold==='custom'?current.custom:current.hold-Math.min(lead,current.hold*.36);
}
export function feedbackDelay(original){
  return Math.max(original,current.feedback);
}
// Windows/Chromium can synthesize a contextmenu before a long custom delay.
// Only the pointer timer should decide whether a finger has held long enough.
export function touchContext(e){
  const native=e.nativeEvent||e;
  return native.pointerType==='touch'||native.sourceCapabilities?.firesTouchEvents===true;
}
