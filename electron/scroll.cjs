const {execFile}=require('node:child_process');
const path=require('node:path');
const {combine,matches,MAX_HEIGHT,MAX_PIXELS}=require('./stitch.cjs');
const {grab}=require('./screenshot.cjs');
const delay=ms=>new Promise(done=>setTimeout(done,ms));
function control(action,point,target='',ticks=1){
  const args=[action,point.x,point.y,process.pid,target,ticks].map(String);
  return new Promise(done=>execFile(path.join(__dirname,'../native/ScrollShot.exe'),args,
    {windowsHide:true,timeout:action==='probe'||action==='uia-step'?1800:900,encoding:'ascii'},(err,out)=>{
      done(!err&&/^\d+-\d+-\d+-\d+$/.test(out)?out:null);
    }));
}
const sameSize=(a,b)=>a.width===b.width&&a.height===b.height;
function capture(electron,{request=control,read=grab,wait=delay}={}){
  const {screen,nativeImage}=electron;
  async function probe(display,size,rect){
    if(rect.width<48||rect.height<100||rect.width*rect.height>=MAX_PIXELS)return null;
    const b=display.bounds;
    const point=screen.dipToScreenPoint({
      x:b.x+Math.floor((rect.x+rect.width/2)*b.width/size.width),
      y:b.y+Math.floor((rect.y+rect.height/2)*b.height/size.height)
    });
    const target=await request('probe',point);
    if(!target)return null;
    const ticks=1;
    return {point,target,rect,size,ticks,display,steps:0};
  }
  async function step(session,alive){
    const scroll=session.scroll;
    if(!scroll||!alive())return {status:'closed'};
    const {point,target,rect,size,display,ticks}=scroll;
    const {width,height}=rect;
    const current=screen.getAllDisplays().find(d=>d.id===display.id);
    if(!current||current.scaleFactor!==display.scaleFactor||!sameSize(current.bounds,display.bounds)||
       current.bounds.x!==display.bounds.x||current.bounds.y!==display.bounds.y)return {status:'changed'};
    const snapshot=async()=>{
      // Keep the touch captured for a held button. Only the toolbar becomes transparent.
      if(!alive())return null;
      session.win.setOpacity(0);
      try{
        await wait(65);
        if(!alive())return null;
        const frame=await read(display,electron);
        if(!sameSize(frame.getSize(),size))return null;
        return frame.crop(rect).toBitmap();
      }finally{if(alive())session.win.setOpacity(1);}
    };
    const valid=async()=>alive()&&await request('check',point,target)===target&&alive();
    if(!await valid())return {status:'changed'};
    const before=await snapshot();
    if(!before||!matches(scroll.last,before,width,height)||!alive())return {status:'changed'};
    const method=scroll.automation?'uia-step':'step';
    if(await request(method,point,target,ticks)!==target)return {status:'changed'};
    await wait(400);
    if(!await valid())return {status:'changed'};
    let frame=await snapshot();
    if(!frame||!await valid())return {status:'changed'};
    const whole=scroll.steps?session.image.toBitmap():scroll.last;
    let result=combine(whole,scroll.last,frame,width,height);
    if(result.status==='end'||result.status==='ambiguous'){
      await wait(190);
      frame=await snapshot();
      if(!frame||!await valid())return {status:'changed'};
      result=combine(whole,scroll.last,frame,width,height);
    }
    // Retry through the target's accessibility provider only when the wheel
    // produced no visible motion. Never scroll again after an ambiguous move.
    let automation=!!scroll.automation;
    if(!automation&&result.status==='end'&&matches(scroll.last,frame,width,height)){
      if(await request('uia-step',point,target,1)===target){
        automation=true;
        await wait(400);
        if(!await valid())return {status:'changed'};
        frame=await snapshot();
        if(!frame||!await valid())return {status:'changed'};
        result=combine(whole,scroll.last,frame,width,height);
      }
    }
    if(result.status!=='ok')return result;
    const image=nativeImage.createFromBitmap(result.bytes,{width,height:result.height,scaleFactor:1});
    if(image.isEmpty()||!sameSize(result,image.getSize()))throw Error('Invalid long image');
    const more=result.height<MAX_HEIGHT&&width*result.height<MAX_PIXELS;
    // Use the first measured shift to tune the next one. Never increase the
    // rate near the end of a document (last partial scroll may be tiny).
    const rate=automation?1:scroll.steps?ticks:Math.max(1,Math.min(5,Math.floor(.34*height/result.shift)));
    return {status:'ok',image,scroll:more?{...scroll,automation,ticks:rate,last:frame,steps:scroll.steps+1}:null,added:result.shift};
  }
  return {probe,step};
}
module.exports={capture,control};
