// Deterministic watercolor background, generated once for all desktop sizes.
import {writeFileSync} from 'node:fs';
let seed=805;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
const waves=Array.from({length:470},(_,i)=>{
  const t=rand(),x=i<350?rand()*1320-20:632+(rand()-.5)*(110+110*t),y=452+t*360,h=1+t*rand()*8,w=10+rand()*(i<350?100:54)*(1+t);
  return '<ellipse cx="'+(x|0)+'" cy="'+(y|0)+'" rx="'+(w|0)+'" ry="'+h.toFixed(1)+'" fill="'+(i<350?(rand()<.3?'#ffd1a1':'#302e56'):'#fff5df')+'" opacity="'+(i<350?.045+rand()*(.115+t**4*.51):.12+rand()*.32).toFixed(2)+'"/>';
});
writeFileSync(new URL('./sunset.svg',import.meta.url),`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 1280 800" preserveAspectRatio="none">
<defs>
<linearGradient id="sky" x2="0" y2="1">
<stop stop-color="#c7ae99"/><stop offset=".38" stop-color="#d69d7b"/><stop offset=".61" stop-color="#c88776"/><stop offset=".78" stop-color="#976f83"/><stop offset="1" stop-color="#8b8495"/></linearGradient>
<linearGradient id="water" x2="0" y2="1">
<stop stop-color="#9c8282"/><stop offset=".21" stop-color="#b08481"/><stop offset=".62" stop-color="#c18f79"/><stop offset="1" stop-color="#797183"/></linearGradient>
<radialGradient id="warm"><stop stop-color="#ffddb1"/><stop offset=".33" stop-color="#ffb484" stop-opacity=".75"/><stop offset="1" stop-color="#f3986b" stop-opacity="0"/></radialGradient>
<radialGradient id="cool"><stop stop-color="#544f7c"/><stop offset="1" stop-color="#685e88" stop-opacity="0"/></radialGradient>
<filter id="ripple" x="-5%" y="-10%" width="110%" height="125%"><feTurbulence type="fractalNoise" baseFrequency=".016 .115" numOctaves="4" seed="14" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="21" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="wash"><feTurbulence type="fractalNoise" baseFrequency=".015" seed="32" numOctaves="6" result="f"/><feDisplacementMap in="SourceGraphic" in2="f" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".3 .38" numOctaves="4" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>
<path fill="url(#sky)" d="M0 0H1280V460H0Z"/>
<ellipse cx="0" cy="391" rx="640" ry="152" fill="url(#cool)" opacity=".6"/>
<ellipse cx="1275" cy="378" rx="580" ry="165" fill="url(#cool)" opacity=".75"/>
<ellipse cx="637" cy="349" rx="309" ry="195" fill="url(#warm)" opacity=".83"/>
<g filter="url(#wash)">
<path fill="#b96348" opacity=".12" stroke="#a84d36" stroke-width="2" d="M-20 185 Q168 258 266 232 T590 361 Q644 386 795 288 T1310 119 V-55 H-20Z"/>
<path fill="#403862" opacity=".14" stroke="#65334b" stroke-width="2" d="M-20 298 Q190 344 362 337 T610 416 Q682 439 808 361 T1310 229 V479 H-20Z"/>
<circle cx="631" cy="340" r="44" fill="#fff7e6" opacity=".7"/>
<path fill="#fff" opacity=".17" d="M582 346Q674 361 684 320Q671 379 583 359Z"/>
</g>
<path fill="url(#water)" d="M0 452H1280V800H0Z"/>
<ellipse cx="630" cy="548" rx="320" ry="250" fill="url(#warm)" opacity=".44"/>
<g filter="url(#ripple)">
<path stroke="#483955" stroke-width="3" opacity=".55" d="M-20 452H1300"/>
${waves.join('\n')}
</g>
<path d="M0 0H1280V800H0Z" filter="url(#grain)" opacity=".26" style="mix-blend-mode:overlay"/>
<path fill="#211e35" opacity=".17" d="M0 0H1280V800H0Z"/></svg>`);