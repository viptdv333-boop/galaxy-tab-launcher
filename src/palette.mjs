export const paletteKey='tablet.palette';
export const basic=[[215,215],[264,264],[340,340],[7,7],[35,35],[141,141],[176,176],[196,196],[219,166],[298,24],[352,264],[119,57]];
// Representative hues of the bundled SVGs and CSS gradients, in area order.
export const presets={sunset:[18,348,265,35],aurora:[218,199,310,29],lagoon:[209,172,189,233],ink:[233,224,259,205]};
const wrap=h=>((Math.round(h)%360)+360)%360;
const apart=(a,b)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
// Accumulate circular hue bins. Ignore transparent borders, highlights and shadows.
export function imageHues(pixels){
  const bins=Array.from({length:24},(_,i)=>({h:i*15,w:0,delta:0}));
  for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
    const max=Math.max(r,g,b),min=Math.min(r,g,b),c=max-min;
    if(a<96||c<16||max<38||min>229)continue;
    const h=60*(max===r?(g-b)/c:max===g?(b-r)/c+2:(r-g)/c+4);
    const nearest=Math.round(h/15),bin=bins[(nearest+24)%24];
    const weight=(a/255)*Math.sqrt(c);
    bin.w+=weight;bin.delta+=(h-nearest*15)*weight;
  }
  const hues=[];
  for(const bin of bins.sort((a,b)=>b.w-a.w)){
    if(!bin.w||bin.w<bins[0].w*.025)break;
    const hue=wrap(bin.h+bin.delta/bin.w);
    if(hues.every(h=>apart(h,hue)>21))hues.push(hue);
    if(hues.length===4)break;
  }
  return hues.length?hues:presets.ink;
}
export function wallpaperChoices(hues){
  const [a,b=wrap(a+36),c=wrap(a-42),d=wrap(a+148)]=hues;
  return [[a,b],[b,c],[c,a],[d,b]];
}
export function normalizePalette(p){
  const mode=p?.mode==='basic'?'basic':'wall';
  const index=Number.isInteger(p?.index)&&p.index>=0&&p.index<(mode==='basic'?basic.length:4)?p.index:0;
  const colors=mode==='basic'?basic[index]:Array.isArray(p?.colors)&&p.colors.length===2&&
    p.colors.every(h=>Number.isInteger(h)&&h>=0&&h<360)?p.colors:[215,215];
  return {enabled:p?.enabled===true,icons:p?.icons===true,mode,index,colors};
}
export function readPalette(){
  try{return normalizePalette(JSON.parse(localStorage.getItem(paletteKey)))}catch{return normalizePalette()}
}
export function savePalette(p){
  const value=JSON.stringify(normalizePalette(p));
  if(localStorage.getItem(paletteKey)===value)return;
  localStorage.setItem(paletteKey,value);
  window.dispatchEvent(new Event(paletteKey));
}
function rgb(h,s,l){
  const k=n=>(n+h/30)%12;
  return [0,8,4].map(n=>Math.round(255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k(n)-3,9-k(n),1)))));
}
export function luminance(color){
  return color.reduce((sum,byte,i)=>{
    const c=byte/255;
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  },0);
}
// Equal lightness in HSL does not imply equal contrast, especially for yellow.
function tone(h,s,target){
  let lo=0,hi=1;
  for(let i=0;i<10;i++){
    const mid=(lo+hi)/2;
    if(luminance(rgb(h,s,mid))>target)hi=mid;else lo=mid;
  }
  return rgb(h,s,lo);
}
export function tones([h,k]){
  return {fill:tone(h,.7,.153),light:tone(h,.76,.108),dark:tone(h,.61,.59),
    ink:tone(h,.68,.035),paper:tone(k,.64,.797),second:tone(k,.62,.43)};
}
export function paletteVars(colors){
  return Object.fromEntries(Object.entries(tones(colors)).map(([name,rgb])=>['--pal-'+name,'rgb('+rgb.join(' ')+')']));
}
export function iconMatrix(colors){
  const {ink,paper}=tones(colors);
  // Interpolate between two palette colors by the original glyph brightness, preserving alpha.
  return [...ink.flatMap((v,i)=>[...[.2126,.7152,.0722].map(w=>w*(paper[i]-v)/255),0,v/255]),0,0,0,1,0].join(' ');
}
