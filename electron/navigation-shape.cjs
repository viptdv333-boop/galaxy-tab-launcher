// BrowserWindow bounds and renderer rectangles are in device-independent pixels.
function navigationShape(bounds,reported,home){
  const {width,height}=bounds;
  if(width<1||height<1)return [];
  if(home)return [{x:0,y:0,width,height}];
  const fallback={x:Math.floor(width*.75),y:0,width:Math.ceil(width*.25),height};
  const valid=r=>r&&['x','y','width','height'].every(k=>Number.isFinite(r[k]))&&r.width>0&&r.height>0;
  const regions=(Array.isArray(reported)?reported:[reported]).filter(valid).slice(0,8);
  return (regions.length?regions:[fallback]).map(r=>{
    const x=Math.max(0,Math.min(width-1,Math.floor(r.x)));
    const y=Math.max(0,Math.min(height-1,Math.floor(r.y)));
    return {x,y,width:Math.max(1,Math.min(width-x,Math.ceil(r.x+r.width)-x)),
      height:Math.max(1,Math.min(height-y,Math.ceil(r.y+r.height)-y))};
  });
}
module.exports={navigationShape};
