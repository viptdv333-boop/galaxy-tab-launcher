const {spawn}=require('node:child_process');
const path=require('node:path');

module.exports=function transfer(action,files){
  if(!['copy','share'].includes(action))return Promise.resolve(false);
  return new Promise(resolve=>{
    const child=spawn(path.join(__dirname,'../native/FileTransfer.exe'),[action],
      {windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:action==='copy'?5000:105000});
    child.on('error',()=>resolve(false));
    child.stdin.on('error',()=>resolve(false));
    child.once('close',code=>resolve(code===0));
    if(action==='share'){
      // Windows requests data as the sheet opens. The target is chosen by the user.
      let output='';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data',chunk=>{
        output+=chunk;
        if(output.trim()==='ready')resolve(true);
      });
    }
    child.stdin.end(files.join('\n'),'utf8');
  });
};
