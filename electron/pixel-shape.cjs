// With the bundled Electron on Windows, SetWindowRgn receives raw pixel
// rectangles even though BrowserWindow.setBounds accepts device-independent
// coordinates. Round shared edges once so there are no gaps at 125/150%.
module.exports=function pixelShape(boxes,scale){
  if(!Number.isFinite(scale)||scale<=0||scale===1)return boxes;
  const px=v=>Math.round(v*scale);
  return boxes.map(({x,y,width,height})=>({
    x:px(x),y:px(y),width:px(x+width)-px(x),height:px(y+height)-px(y)
  }));
};
