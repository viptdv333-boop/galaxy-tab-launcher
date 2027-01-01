const assert=require('node:assert/strict');
const open=require('./electron/file-open.cjs');
const {fileType}=require('./electron/file-types.cjs');
(async()=>{
  const calls=[];
  const start=async (program,file)=>{calls.push([program,file]);return true};
  const shell={openPath:async file=>{calls.push(['default',file]);return ''}};
  const config='C:\\Demo folder\\One & Two.exe.CONFIG';
  const unknown='C:\\Demo folder\\file.unknown';
  const pdf='C:\\Demo folder\\test.pdf';
  assert.equal(fileType(config),'document');
  for(const [file,mode,program] of [
    [config,'open','notepad.exe'], [config,'open-with','OpenWith.exe'],
    [pdf,'open','default'], [pdf,'notepad','notepad.exe'],
    [unknown,'open','OpenWith.exe'], [unknown,'open-with','OpenWith.exe']
  ]){
    assert.equal(await open(shell,file,mode,start),true);
    assert.deepEqual(calls.splice(0),[[program,file]]);
  }
  assert(await open({openPath:async()=> 'No association'},pdf,'open',start));
  assert.deepEqual(calls.splice(0),[['OpenWith.exe',pdf]]);
  assert.equal(await open(shell,config,'invalid',start),false);
  assert.equal(calls.length,0);
  console.log('OK: file open, association fallback, text, Windows picker and invalid modes');
})().catch(error=>{console.error(error);process.exitCode=1});
