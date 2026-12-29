// Share the same cutout geometry between the crop canvas, both shell
// windows and the palette sampler. The saved record only carries a key.
const paths=[
  ['none','Без рамки',''],
  ['round','Скруглённая','M16 7H84Q94 7 94 20V80Q94 93 84 93H16Q6 93 6 80V20Q6 7 16 7Z',true],
  ['circle','Круг','M50 5A45 45 0 1 1 50 95A45 45 0 1 1 50 5Z'],
  ['arch','Арка','M11 90V44A39 39 0 0 1 89 44V90Q89 95 84 95H16Q11 95 11 90Z'],
  ['oval','Овал','M50 7A44 43 0 1 1 50 93A44 43 0 1 1 50 7Z',true],
  ['heart','Сердце','M50 92C43 86 4 59 4 34C4 7 35 0 50 20C65 0 96 7 96 34C96 59 57 86 50 92Z'],
  ['flower','Цветок','M50 12C61 -4 81 6 80 22C97 19 105 39 89 50C105 61 97 81 80 78C81 94 61 104 50 88C39 104 19 94 20 78C3 81 -5 61 11 50C-5 39 3 19 20 22C19 6 39 -4 50 12Z']
];
export const frames=paths.map(([key,title,path,stretch])=>{
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="'+
    (stretch?'none':'xMidYMid meet')+'"><path fill="white" d="'+path+'"/></svg>';
  return {key,title,path,stretch,mask:path?'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")':'none'};
});
export const frameColors=[
  ['#ede2cf','Песочный'],['#fffafa','Белый'],['#22222a','Графитовый'],['#596880','Серый'],
  ['#a8cbed','Голубой'],['#4451a6','Синий'],['#c9b8ee','Сиреневый'],['#efb2bd','Розовый'],
  ['#b74650','Красный'],['#ee986f','Персиковый'],['#efca65','Золотой'],['#a4c9ae','Мятный'],['#265859','Изумрудный']
];
export const shapeOf=key=>frames.find(f=>f.key===key)||frames[0];

export function sampleMat(ctx,frame,w,h){
  const shape=shapeOf(frame.shape);
  if(!shape.path||!frame.opacity)return;
  const {width,height}=ctx.canvas;
  const x=shape.stretch?width:width*Math.min(1,h/w);
  const y=shape.stretch?height:height*Math.min(1,w/h);
  ctx.save();
  ctx.filter='none';
  ctx.translate((width-x)/2,(height-y)/2);
  ctx.scale(x/100,y/100);
  const path=new Path2D(shape.path);
  path.rect(-1000,-1000,2100,2100);
  ctx.fillStyle=frame.color;
  ctx.globalAlpha=frame.opacity;
  ctx.fill(path,'evenodd');
  ctx.restore();
}
