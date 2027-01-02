// Prefer the largest local Steam icon over the padded Windows shortcut thumbnail.
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=async function steamArt(file){
 try{
  const text=await fs.readFile(file,'utf8');
  const icon=text.match(/^IconFile=([^\r\n]+)$/mi)?.[1]?.trim();
  if(!icon||!/^([a-z]:\\)(?:[^<>:"|?*]+\\)*steam\\games\\[0-9a-f]{40}\.ico$/i.test(icon)||path.resolve(icon)!==icon)return;
  if((await fs.stat(icon)).size>2e6)return;
  const b=await fs.readFile(icon);
  if(b.readUInt32LE(0)!==65536||b.readUInt16LE(4)>64)return;
  let best=0,png;
  const {nativeImage}=require('electron');
  for(let i=6;i<6+b.readUInt16LE(4)*16;i+=16){
    const n=b[i]||256,off=b.readUInt32LE(i+12),end=off+b.readUInt32LE(i+8);
    if(n<=best||n!==(b[i+1]||256)||end>b.length)continue;
    const v=b.subarray(off,end);
    if(v.readUInt32BE(0)===0x89504e47&&v.readUInt32BE(16)===n&&v.readUInt32BE(20)===n)png=v;
    else if(v.readUInt32LE(0)===40&&v.readUInt16LE(14)===32&&v.readUInt32LE(16)===0&&v.length>=40+4*n*n){
      const raw=Buffer.alloc(n*n*4);
      for(let y=0;y<n;y++)v.copy(raw,y*n*4,40+(n-1-y)*n*4,40+(n-y)*n*4);
      let opaque=false;
      for(let p=0;p<raw.length;p+=4){const a=raw[p+3];if(a)opaque=true;for(let j=0;j<3;j++)raw[p+j]=Math.round(raw[p+j]*a/255)}
      if(!opaque)continue;
      png=nativeImage.createFromBitmap(raw,{width:n,height:n}).toPNG();
    }else continue;
    best=n;
  }
  if(png)return 'data:image/png;base64,'+png.toString('base64');
 }catch{}
};
