// Electron bitmaps are top-down BGRA. Detect vertical motion from pixels that
// actually changed, so sticky headers and stationary margins cannot win a vote.
const MAX_PIXELS=24000000,MAX_HEIGHT=16000;
const diff=(a,b)=>Math.max(Math.abs((a&255)-(b&255)),Math.abs((a>>>8&255)-(b>>>8&255)),Math.abs((a>>>16&255)-(b>>>16&255)));
function sample(buf,width,height){
  if(!Buffer.isBuffer(buf)||buf.length!==4*width*height)throw Error('Invalid frame');
  const stride=Math.max(1,Math.floor(width/150)),cols=Math.floor(width/stride);
  const pixels=new Uint32Array(cols*height);
  for(let y=0;y<height;y++)for(let x=0;x<cols;x++)
    pixels[y*cols+x]=buf.readUInt32LE((width*y+Math.floor((x+.5)*stride))*4);
  return {pixels,cols};
}
function matches(prev,next,w,h){
  const a=sample(prev,w,h),b=sample(next,w,h);
  let changed=0;
  const allowance=Math.max(4,Math.floor(a.pixels.length*.015));
  for(let i=0;i<a.pixels.length;i++)if(diff(a.pixels[i],b.pixels[i])>16&&++changed>allowance)return false;
  return true;
}
function displacement(prev,next,w,h){
  if(w<48||h<80)return {status:'small'};
  const {pixels:a,cols}=sample(prev,w,h),{pixels:b}=sample(next,w,h);
  const changes=[],lines=[];
  for(let y=0;y<h;y++){
    const points=[];
    for(let x=2;x<cols-2;x++){
      const j=y*cols+x;
      if(diff(a[j],b[j])>16)points.push(j);
    }
    if(points.length>=Math.max(2,cols*.015)){changes.push(points);lines.push(y);}
  }
  const total=changes.length;
  if(total<5)return {status:'end'};
  // Each useful row votes for its best offset. Require non-flat neighbours
  // so repeated whitespace between lines of text cannot look like motion.
  const candidates=[],step=Math.max(1,Math.floor(total/130));
  const first=lines[0],last=lines.at(-1);
  const max=Math.min(Math.floor(h*.78),last-first-4);
  for(let d=1;d<=max;d++){
    let eligible=0,hits=0,fit=0;
    for(let i=0;i<total&&lines[i]+d<=last;i+=step){
      let misses=0,seen=0;
      const points=changes[i],jump=Math.max(1,Math.floor(points.length/16));
      for(let k=0;k<points.length;k+=jump){
        const j=points[k],p=j+cols*d;
        if(diff(a[p],b[j])>12)misses++;
        seen++;
      }
      eligible++;
      if(misses<=seen*.2){hits++;fit+=1-misses/seen;}
    }
    if(hits>=Math.max(5,total/step*.13)&&hits>=eligible*.64)
      candidates.push({d,quality:fit/eligible*Math.pow(eligible*step/total,.16)});
  }
  candidates.sort((x,y)=>y.quality-x.quality);
  const best=candidates[0];
  if(!best||candidates.some(r=>Math.abs(r.d-best.d)>2&&r.quality>=best.quality*.968))return {status:'ambiguous'};
  // Join inside a matching band, not at the top/bottom of a sticky bar.
  const d=best.d,mid=(first+last-d)/2;
  let seam=-1,run=0,score=-Infinity;
  for(let y=first;y<=last-d;y++){
    let bad=0;
    for(let x=1;x<cols-1;x++){
      const j=cols*y+x;
      if(diff(a[j+d*cols],b[j])>18)bad++;
    }
    if(bad>Math.max(2,cols*.05)){run=0;continue;}
    run++;
    const value=Math.min(run,24)-Math.abs(y-5-mid)/h;
    if(run>=6&&value>score){seam=y-Math.min(5,Math.floor(run/2));score=value;}
  }
  return seam<0?{status:'ambiguous'}:{status:'ok',shift:d,seam};
}
function combine(whole,previous,next,width,height){
  if(whole.length%(4*width)||whole.length<previous.length)throw Error('Invalid size');
  const result=displacement(previous,next,width,height);
  if(result.status!=='ok')return result;
  const rows=whole.length/(4*width),newHeight=rows+result.shift;
  if(newHeight>MAX_HEIGHT||width*newHeight>MAX_PIXELS)return {status:'limit'};
  const end=(rows-height+result.seam+result.shift)*width*4;
  const tail=result.seam*width*4;
  return {...result,width,height:newHeight,bytes:Buffer.concat([whole.subarray(0,end),next.subarray(tail)])};
}
module.exports={matches,displacement,combine,MAX_PIXELS,MAX_HEIGHT};
