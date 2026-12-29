// Existing folders store a preset index. Custom values are strict sRGB + alpha.
export const colors=['#e9ecf4cb','#85bfffde','#ffb5bfde','#bba6ffde','#ffd283de','#99e6cede','#3f444ddb'];
export function safeColor(c){
  if(Number.isInteger(c)&&c>=0&&c<colors.length)return c;
  return typeof c==='string'&&/^#[0-9a-f]{8}$/i.test(c)?c.toLowerCase():0;
}
export function folderColor(c){
  const value=safeColor(c);
  return typeof value==='string'?value:colors[value];
}
export function channels(c){
  const [red,green,blue,alpha]=folderColor(c).slice(1).match(/../g).map(n=>parseInt(n,16)/255);
  const v=Math.max(red,green,blue),delta=v-Math.min(red,green,blue);
  const angle=!delta?0:red===v?(green-blue)/delta:green===v?2+(blue-red)/delta:4+(red-green)/delta;
  return {h:(angle*60+360)%360,s:v?delta/v:0,v,alpha};
}
export function packed({h,s,v,alpha}){
  const rgb=[5,3,1].map(n=>{
    const x=(n+h/60)%6;
    return v*(1-s*Math.max(0,Math.min(x,4-x,1)));
  });
  const hex='#'+[...rgb,alpha].map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join('');
  const index=colors.indexOf(hex);
  return index<0?hex:index;
}
