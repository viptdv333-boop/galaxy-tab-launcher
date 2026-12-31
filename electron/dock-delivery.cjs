const {isDeepStrictEqual}=require('node:util');
const delivered=new WeakMap();
function deliver(contents,dock){
  if(contents.isDestroyed()||isDeepStrictEqual(delivered.get(contents),dock))return;
  contents.send('dex',{dock});
  delivered.set(contents,dock);
}
function reset(contents){delivered.delete(contents)}
module.exports={deliver,reset};
