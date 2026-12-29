// Measured from the top of the usable display in Chromium DIPs. All drag
// sources, including the native dock bridge, must agree on the cancel target.
export const cancelWidth=144,cancelHeight=50;
export function overCancel(x,y,width,height){
  return Math.abs(x-width/2)<=cancelWidth/2&&y>=height-cancelHeight;
}
export function zoneAt(x,y,width,height){
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0||
     x<0||x>=width||y<0||y>=height-28||overCancel(x,y,width,height))return 'cancel';
  const u=x/width,v=y/height;
  const sides=[['left',u],['right',1-u],['top',v],['bottom',1-v]];
  return sides.reduce((best,s)=>s[1]<best[1]?s:best,['popup',.28])[0];
}
