'use strict';
const assert=require('node:assert/strict');
const {merge}=require('./electron/catalog-merge.cjs');
const {canonicalPages}=require('./src/uninstalled.mjs');
const target='C:\\Games\\PCSX2.exe';
const rows=merge([
 {id:'a',target,name:'PCSX2'},
 {id:'b',name:'PCSX2',target:'D:\\Apps\\PCSX2.exe',origin:'portable',portable:true},
 {id:'game',target,name:'NHL',arguments:'-batch game.chd'},
 {id:'one',name:'Browser',target:'C:\\Web\\chrome.exe',arguments:'--source-shortcut-location=desktop'},
 {id:'two',name:'Browser',target:'C:\\Web\\chrome.exe',arguments:'--source-shortcut-location=start-menu'},
 {id:'p1',name:'Web',target:'C:\\Web\\chrome.exe',arguments:'--profile-directory=1'},
 {id:'p2',name:'Web',target:'C:\\Web\\chrome.exe',arguments:'--profile-directory=2'},
 {id:'s1',name:'Steam Game',steam:'241'},
 {id:'s2',name:'Steam Game',steam:'241',origin:'steam'},
]);
assert.deepEqual(rows.map(a=>a.id),['a','game','one','p1','p2','s1']);
const aliases=new Map(rows.flatMap(a=>(a.aliases||[]).map(id=>[id,a.id])));
assert.deepEqual(canonicalPages([['b',null,'a',{members:['one','two','game']}]],aliases),[['a',null,null,{members:['one','game']}]]);
assert.deepEqual(canonicalPages([['one','two','other','other']],aliases),[['one',null,'other','other']]);
async function main(){
 let answer=0,recycled=[],mockStamp=1;
 const item={id:'installer',target:'C:\\Desktop\\Example.exe',name:'Example',portable:true,desktopFile:true};
 const win={isVisible:()=>true,isDestroyed:()=>false,isFocused:()=>true,isMinimized:()=>false};
 const remove=require('./electron/uninstall.cjs')({
  find:async()=>item,stamp:()=>mockStamp,show:async(w,options)=>{
    assert.equal(options.defaultId,0);
    if(answer===2)mockStamp++;
    return {response:answer===0?0:1};
  },feedback:()=>{},recycle:async file=>recycled.push(file),refresh:async()=>{}
 });
 assert.equal(await remove(win,item),false);
 answer=2;assert.equal(await remove(win,item),false);
 assert.equal(recycled.length,0);
 answer=1;assert.equal(await remove(win,item),true);
 assert.deepEqual(recycled,[item.target]);
 if(process.platform==='win32'){
  const path=require('path'),os=require('os'),fs=require('fs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'file-tile-check-'));
  const file=path.join(dir,'Тест.unknown');
  fs.writeFileSync(file,'test');
  const store=require('./electron/home-files.cjs')({
   safeStorage:{encryptStringAsync:async s=>Buffer.from(s),decryptStringAsync:async b=>({result:b.toString()})},
   dialog:{showMessageBox:async(_,options)=>{
     assert(options.detail.includes(file));if(answer===2)fs.appendFileSync(file,'modified');
     return {response:answer?1:0};
   }},shell:{trashItem:async p=>recycled.push(p)}
  });
  const [tile,folder]=(await store(win,'pin',[file,dir])).items;
  assert.equal(await store(win,'trash',folder),null);
  answer=0;assert.equal((await store(win,'trash',tile)).error,'cancelled');
  answer=2;assert.equal((await store(win,'trash',tile)).error,'changed');
  assert(!((await store(win,'trash',{...tile,name:'other'}))?.ok));
  answer=1;assert.equal((await store(win,'trash',tile)).ok,true);
  assert.deepEqual(recycled,[item.target,file]);
  fs.unlinkSync(file);fs.rmdirSync(dir);
 }
 console.log('OK catalog, profiles, layout aliases, trash confirmation, cancellation, stale state and invalid file tokens');
}
main().catch(e=>{console.error(e);process.exitCode=1});
