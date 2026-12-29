const fs=require('node:fs'),path=require('node:path');
const {execFile}=require('node:child_process');
const codes=['en','ru','fr','de','zh','it','mn','es','tr'];
const valid=x=>codes.includes(x);
function resolve(tags){return tags.map(x=>String(x).toLowerCase().split(/[-_]/)[0]).find(valid)||'en'}
module.exports=function attach({app,ipcMain,BrowserWindow}){
  const file=path.join(process.env.GALAXY_SMOKE_PROFILE?app.getPath('userData'):path.join(process.env.LOCALAPPDATA||app.getPath('userData'),'GalaxyShell'),'ui-language.txt');
  const mode=()=>{try{const s=fs.readFileSync(file,'utf8').trim();if(valid(s)||s==='system')return s}catch{}return 'system'};
  const read=()=>{const selected=mode();return selected==='system'?resolve(app.getPreferredSystemLanguages()):selected};
  let current=read(),selection=mode();
  const notify=()=>{const next=read(),selected=mode();if(next!==current||selected!==selection){current=next;selection=selected;for(const w of BrowserWindow.getAllWindows())if(!w.isDestroyed())w.webContents.send('ui-locale',next)}};
  const trusted=e=>e.senderFrame===e.sender.mainFrame;
  ipcMain.handle('ui-locale-read',e=>trusted(e)?current:'en');
  ipcMain.handle('ui-locale-set',(e,code)=>{
    if(!trusted(e)||!valid(code)&&code!=='system')return false;
    try{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',code,'utf8');fs.renameSync(file+'.tmp',file);notify();return true}catch{return false}
  });
  ipcMain.handle('ui-locale-mode',e=>trusted(e)?mode():null);
  ipcMain.handle('ui-windows-languages',e=>{
    if(!trusted(e))return [];
    const exe=path.join(process.env.WINDIR,'System32/WindowsPowerShell/v1.0/powershell.exe');
    return new Promise(resolve=>execFile(exe,['-NoProfile','-NonInteractive','-Command',
      '[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); @(Get-WinUserLanguageList | ForEach-Object {$_.LanguageTag}) | ConvertTo-Json -Compress'],
      {windowsHide:true,timeout:12000,maxBuffer:65536},(err,out)=>{
        if(err)return resolve([]);try{const tags=JSON.parse(out);resolve((Array.isArray(tags)?tags:[tags]).filter(t=>typeof t==='string'&&/^[a-z0-9-]{2,35}$/i.test(t)))}catch{resolve([])}
      }));
  });
  ipcMain.handle('ui-system-keyboard',e=>{
    if(!trusted(e))return false;
    return new Promise(resolve=>execFile(path.join(process.env.WINDIR,'System32','osk.exe'),[],
      {windowsHide:false,timeout:0},err=>{if(err)resolve(false)}).once('spawn',()=>resolve(true)));
  });
  fs.watchFile(file,{interval:700,persistent:false},notify);
  const timer=setInterval(notify,30000);timer.unref();app.on('browser-window-focus',notify);
  app.once('before-quit',()=>{clearInterval(timer);fs.unwatchFile(file,notify);app.removeListener('browser-window-focus',notify)});
};
