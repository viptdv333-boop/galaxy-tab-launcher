const fs=require('node:fs/promises');
const path=require('node:path');
const {execFile}=require('node:child_process');
function fallback(display,{screen,nativeImage}){
  const {x,y,width,height}=display.bounds;
  const pt=screen.dipToScreenPoint({x:x+Math.floor(width/2),y:y+Math.floor(height/2)});
  return new Promise((resolve,reject)=>{
    execFile(path.join(__dirname,'../native/ScreenPng.exe'),[String(pt.x),String(pt.y)],
      {windowsHide:true,encoding:'buffer',maxBuffer:96*1024*1024,timeout:6000},(err,bytes)=>{
        if(err)return reject(err);
        const image=nativeImage.createFromBuffer(bytes);
        if(image.isEmpty())return reject(Error('No screen'));
        resolve(image);
      });
  });
}
async function grab(display,electron,backup=fallback){
  const {desktopCapturer}=electron;
  const {width,height}=display.bounds;
  const pixels=n=>Math.round(n*display.scaleFactor);
  let image,timer;
  try{
    const screens=await Promise.race([desktopCapturer.getSources({
      types:['screen'],thumbnailSize:{width:pixels(width),height:pixels(height)}
    }),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),2300)})]);
    const src=screens.find(s=>s.display_id===String(display.id))||
      (screens.length===1&&!screens[0].display_id?screens[0]:null);
    if(src&&!src.thumbnail.isEmpty())image=src.thumbnail;
  }catch{}finally{clearTimeout(timer);}
  if(!image&&electron.screen)image=await backup(display,electron);
  if(!image)throw Error('No screen');
  return image;
}
function withoutBars(rect,size,display,insets={}){
  const unit=size.height/display.bounds.height;
  const y=Math.max(rect.y,Math.round((insets.top||0)*unit));
  const bottom=Math.min(rect.y+rect.height,size.height-Math.round((insets.bottom||0)*unit));
  if(bottom<=y)throw Object.assign(Error('Selection only contains system bars'),{code:'BARS_ONLY'});
  return {...rect,y,height:bottom-y};
}
async function save(image,electron,disk=fs,replace=null,options={}){
  const {clipboard,app}=electron;
  const png=image.toPNG();
  if(!png.length)throw Error('Empty PNG');
  let copied=false,saved=false,file;
  try{
    if(electron.ClipboardItem&&clipboard.write){
      const item=new electron.ClipboardItem({'image/png':new Blob([png],{type:'image/png'})});
      await clipboard.write([item]);
      copied=await clipboard.has('image/png');
    }else{
      await clipboard.writeImage(image);
      copied=!clipboard.readImage||!(await clipboard.readImage()).isEmpty();
    }
  }catch{}
  try{
    const dir=options.folder||path.join(app.getPath('pictures'),'Screenshots');
    if(!options.custom)await disk.mkdir(dir,{recursive:true});
    const ext=options.format==='jpg'?'.jpg':'.png';
    const bytes=ext==='.jpg'?image.toJPEG(94):png;
    if(!bytes.length)throw Error('Empty capture');
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    file=path.join(dir,'DeX-'+stamp+ext);
    if(file===replace?.path)file=path.join(dir,'DeX-'+stamp+'-1'+ext);
    await disk.writeFile(file,bytes,{flag:'wx'});
    // Only update this session's unmodified output. Keep a separate file if
    // a viewer edited, replaced or locked the previous one.
    if(replace&&path.dirname(replace.path)===dir&&path.extname(replace.path)===ext&&replace.path!==file){
      try{
        const stat=await disk.lstat(replace.path);
        if(stat.isFile()&&stat.ino===replace.ino&&stat.size===replace.size&&stat.mtimeMs===replace.mtimeMs){
          await disk.rename(file,replace.path);
          file=replace.path;
        }
      }catch{}
    }
    saved=!disk.stat||(await disk.stat(file)).size===bytes.length;
  }catch{}
  if(!saved&&!copied)throw Error('Screenshot failed');
  return {copied,file:saved?file:null,message:copied&&saved?'Снимок сохранён и скопирован':copied?'Снимок только в буфере обмена':'Снимок сохранён'};
}
async function takeScreenshot(display,electron,disk=fs,backup=fallback){
  return (await save(await grab(display,electron,backup),electron,disk)).message;
}
function region({width,height},r){
  if(!r)return {x:0,y:0,width,height};
  if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0)throw Error('Invalid selection');
  const px=(v,size)=>Math.min(size,Math.max(0,Math.round(v*size)));
  const x=px(r.x,width),y=px(r.y,height);
  const w=px(r.x+r.w,width)-x,h=px(r.y+r.h,height)-y;
  if(w<1||h<1)throw Error('Empty selection');
  return {x,y,width:w,height:h};
}
module.exports=Object.assign(takeScreenshot,{grab,save,region,withoutBars});
