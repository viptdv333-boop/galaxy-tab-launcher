const {execFile}=require('node:child_process');
const path=require('node:path');
const helper=path.join(__dirname,'../native/ShotText.exe');
const tag=s=>typeof s==='string'&&/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,3}$/i.test(s);
async function extract(image,language,signal){
  const {width,height}=image.getSize();
  if(width>10000||width*height>32000000)return {error:'size'};
  if(language!=='auto'&&!tag(language))return {error:'language'};
  const bytes=image.toBitmap();
  if(bytes.length!==width*height*4||signal.aborted)return {error:'failed'};
  return new Promise(resolve=>{
    const child=execFile(helper,[String(width),String(height),language],
      {signal,timeout:25000,windowsHide:true,encoding:'utf8',maxBuffer:4194304},(err,out)=>{
        if(err)return resolve({error:err.code===3?'language':'failed'});
        try{
          const data=JSON.parse(out);
          if(data.languages.every(tag)&&data.languages.includes(data.language)&&Array.isArray(data.lines)&&
             data.lines.every(l=>typeof l.text==='string'&&[l.x,l.y,l.w,l.h].every(Number.isInteger)&&l.w>0&&l.h>0))
            return resolve(data);
        }catch{}
        resolve({error:'failed'});
      });
    child.stdin.on('error',()=>{}); // Abort can close the pipe during a write.
    child.stdin.end(bytes);
  });
}
function selected(result,indices){
  if(!result?.lines||!Array.isArray(indices)||!indices.length||indices.length>result.lines.length)return '';
  if(!indices.every((i,n)=>Number.isInteger(i)&&i>=0&&i<result.lines.length&&(!n||i>indices[n-1])))return '';
  return indices.map(i=>result.lines[i].text).join('\r\n');
}
module.exports={extract,selected};
