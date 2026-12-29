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
  let clear=0,solid=0,pale=0;
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<24)clear++;
    if(data[i+3]<144)continue;
    solid++;
    if(Math.min(data[i],data[i+1],data[i+2])>=220)pale++;
  }
  const white=clear>=150&&solid>=16&&pale>=solid*.985;
  if(results.size>=256)results.delete(results.keys().next().value);
  results.set(src,white);
  return white;
}
export function checkIconContrast(event){
  const image=event.currentTarget;
  image.toggleAttribute('data-white-glyph',whiteGlyph(image));
}
