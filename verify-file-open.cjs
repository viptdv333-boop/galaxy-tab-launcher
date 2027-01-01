const assert=require('node:assert/strict');
const open=require('./electron/file-open.cjs');
const {canRunAs}=require('./src/fileActions.mjs');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
(async()=>{
  const calls=[];
  const start=async (program,file)=>{calls.push([program,file]);return true};
  let result=0;
  const invoke=async (mode,file)=>{calls.push([mode,file]);return result};
  const config='C:\\Demo folder\\One & Two.exe.CONFIG';
  const unknown='C:\\Demo folder\\file.unknown';
  const exe='C:\\Demo folder\\My app.exe';
  for(const file of [config,unknown,exe,'C:\\test.lnk','C:\\test.docx']){
    assert(await open(file,'open',invoke,start));
    assert.deepEqual(calls.splice(0),[['open',file]]);
  }
  for(const ext of ['EXE','com','lnk','bat','CMD','msc','msi','ps1']){
    const file='C:\\Demo folder\\One & Two.'+ext;
    assert(canRunAs(file));
    assert(await open(file,'runas',invoke,start));
    assert.deepEqual(calls.splice(0),[['runas',file]]);
  }
  assert(!await open(config,'runas',invoke,start));
  assert(!await open(exe,'invalid',invoke,start));
  assert.equal(calls.length,0);
  for(const [code,error] of [[1223,'cancelled'],[5,'denied'],[1260,'denied'],[2,'missing'],[1155,'unavailable']]){
    result=code;
    await assert.rejects(open(exe,'runas',invoke,start),{fileError:error});
    assert.deepEqual(calls.splice(0),[['runas',exe]]);
  }
  result=1155;
  for(const [file,tool] of [[config,'notepad.exe'],[unknown,'OpenWith.exe']]){
    assert(await open(file,'open',invoke,start));
    assert.deepEqual(calls.splice(0),[['open',file],[tool,file]]);
  }
  assert(await open(config,'open-with',invoke,start));
  assert(await open(unknown,'notepad',invoke,start));
  assert.deepEqual(calls.splice(0),[['OpenWith.exe',config],['notepad.exe',unknown]]);
  console.log('PASS: shell associations, picker, runas, UAC cancellation and refusal without retry');
  if(process.platform!=='win32')return;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Galaxy-file-action-'));
  const demo=path.join(dir,'test.exe'),document=path.join(dir,'file.txt');
  try{
    fs.writeFileSync(demo,'fixture');fs.writeFileSync(document,'fixture');
    let focus=true;
    const service=require('./electron/tablet-files.cjs')({
      roots:async()=>[{file:dir,name:'Downloads'}],focused:()=>focus,
      open:async (file,mode)=>{calls.push([mode,file]);return true}
    });
    const files=async(action,params={})=>service.request({action,...params});
    const root=(await files('list')).items[0];
    const rows=(await files('list',{at:root.id})).items;
    const ids=rows.filter(x=>x.name==='test.exe').map(x=>x.id);
    assert.equal(ids.length,1);
    assert((await files('runas',{ids,name:'other.exe'})).ok);
    assert.deepEqual(calls.splice(0),[['runas',demo]]);
    assert((await files('runas',{ids:rows.map(x=>x.id)})).error);
    assert((await files('runas',{ids:rows.filter(x=>x.name==='file.txt').map(x=>x.id)})).error);
    focus=false;assert.equal((await files('runas',{ids})).error,'focus');
    focus=true;fs.appendFileSync(demo,'changed');
    assert.equal((await files('runas',{ids})).error,'missing');
    assert.equal(calls.length,0);
    console.log('PASS: validated selection, modified file, multi-selection, focused window');
  }finally{
    fs.unlinkSync(demo);fs.unlinkSync(document);fs.rmdirSync(dir);
  }
})().catch(error=>{console.error(error);process.exitCode=1});
