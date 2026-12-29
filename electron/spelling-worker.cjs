const {parentPort}=require('node:worker_threads');
const dictionaries=new Map();
async function spell(lang){
  if(!dictionaries.has(lang))dictionaries.set(lang,(async()=>{
    const [{default:nspell},{default:dict}]=await Promise.all([
      import('nspell'),lang==='ru'?import('dictionary-ru'):import('dictionary-en')
    ]);
    return nspell(dict);
  })());
  return dictionaries.get(lang);
}
parentPort.on('message',async ({id,word,lang})=>{
  try{
    const s=await spell(lang);
    const valid=s.correct(word);
    parentPort.postMessage({id,result:{valid,words:valid?[]:s.suggest(word).slice(0,3)}});
  }catch{parentPort.postMessage({id,result:null})}
});
