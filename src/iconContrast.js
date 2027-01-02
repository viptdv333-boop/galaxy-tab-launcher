// Windows may supply a white, transparent taskbar glyph even for a light tile.
// Check the pixels, not the localized name or package ID (which may also host other apps).
const results=new Map();
let context;
function whiteGlyph(image){
  const src=image.currentSrc||image.src;
  if(!src.startsWith('data:image/png'))return false;
  if(results.has(src))return results.get(src);
  if(!context){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)return false;
  }
  context.clearRect(0,0,32,32);
  context.drawImage(image,0,0,32,32);
  const data=context.getImageData(0,0,32,32).data;
  let clear=0,solid=0,pale=0,left=32,top=32,right=-1,bottom=-1;
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<24)clear++;
    if(data[i+3]<144)continue;
    const x=(i>>2)%32,y=i>>7;
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(top,y);bottom=Math.max(bottom,y);
    solid++;
    if(Math.min(data[i],data[i+1],data[i+2])>=220)pale++;
  }
  const white=clear>=150&&solid>=16&&pale>=solid*.985;
  if(results.size>=256)results.delete(results.keys().next().value);
  const size=Math.max(right-left+1,bottom-top+1);
  // Full-bleed artwork reaches the mask. Transparent logos share one optical size.
  const full=solid>size*size*.91&&size>0;
  const extent=white?32:full?32:27;
  const fit={white,transform:solid>4&&size>0?
    'scale('+Math.min(5,extent/size)+') translate('+((31-left-right)*100/64)+'%,'+((31-top-bottom)*100/64)+'%)':''};
  results.set(src,fit);
  return fit;
}
export function checkIconContrast(event){
  const image=event.currentTarget;
  const fit=whiteGlyph(image);
  image.toggleAttribute('data-white-glyph',!!fit?.white);
  if(image.closest('.symbol.native,.appEmblem'))image.style.transform=fit?.transform||'';
}
