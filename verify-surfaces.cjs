// Use touch input on an isolated profile, without switching the desktop or starting user applications.
const {app,BrowserWindow,ipcMain}=require('electron');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dex-icon-check-'));
app.setPath('userData',path.join(dir,'profile'));app.disableHardwareAcceleration();
const wait=ms=>new Promise(r=>setTimeout(r,ms)),calls=[];
const apps=['files','settings','calc','mail','browser'].map((id,i)=>({id,name:['Мои файлы','Настройки','Калькулятор','Почта','Браузер'][i]}));
ipcMain.handle('ui-locale-read',()=> 'ru');
const entries={preferences:()=>null,'notice-repeat':()=>null,'key-layout':()=>({auto:false}),
 'get-apps':()=>apps,'read-theme':()=>null,dock:()=>[],'get-os-state':()=>({wifi:true,batteryPercent:76,acConnected:false}),
 'open-settings':(_,key)=>calls.push(key),'launch-app':(_,key)=>calls.push(key)};
for(const [key,fn] of Object.entries(entries))ipcMain.handle('android-shell:'+key,fn);
app.whenReady().then(async()=>{

 const surfaces=require('./electron/surfaces.cjs');
 const open=async(hash,width,height)=>{
   const win=new BrowserWindow({show:false,width,height,frame:false,transparent:hash==='bar',
     webPreferences:{offscreen:true,backgroundThrottling:false,contextIsolation:true,sandbox:true,
       preload:path.join(__dirname,'electron/preload.cjs')}});
   await win.loadFile(path.join(__dirname,'dist/index.html'),{hash});
   return {win,isVisible:()=>true,isDestroyed:()=>win.isDestroyed(),isMinimized:()=>false,webContents:win.webContents};
 };
 const [home,bar]=await Promise.all([open('desktop',1200,752),open('bar',1200,40)]);
 for(const [w,h] of [[1200,752],[900,620],[752,1200],[600,860],[1600,1000]]){
   home.win.setSize(w,h);
   bar.win.setSize(w,Math.round(Math.max(40,Math.min(60,h*.042+8))));
   bar.webContents.send('dex',{onDesktop:true,dock:Array.from({length:10},(_,i)=>({id:'test'+i,name:'Test '+i}))});
   await wait(450);
   const status=await surfaces.check(home,bar);
   console.log(w,h,status);
   if(!status){
     for(const [win,role] of [[home,'desktop'],[bar,'bar']])console.log(await win.webContents.executeJavaScript('('+surfaces.inspectSurface.toString()+')("'+role+'")'),await win.webContents.executeJavaScript("document.querySelector('#root').firstChild?.className"));
   }
   assert.ok(status?.includes('navigation 4/4'));
   assert.equal(await surfaces.check(home,bar,true),null);
   bar.webContents.send('dex',{navigation:{gestures:true,sensitivity:2}});
   await wait(130);
   assert.equal(await surfaces.check(home,bar),null);
   assert.ok((await surfaces.check(home,bar,true))?.includes('gestures 2/2'));
   const grip="document.querySelector('[data-gesture-handle]')";
   await bar.webContents.executeJavaScript(grip+'.disabled=true');
   assert.equal(await surfaces.check(home,bar,true),null);
   await bar.webContents.executeJavaScript(grip+'.disabled=false');
   bar.webContents.send('dex',{navigation:{gestures:false,sensitivity:2}});
   await wait(130);
 }
 const mutate=(s)=>bar.webContents.executeJavaScript("document.querySelector('.navigation button')."+s);
 await mutate("disabled=true");assert.equal(await surfaces.check(home,bar),null);
 await mutate("disabled=false");
 await mutate("style.visibility='hidden'");assert.equal(await surfaces.check(home,bar),null);
 await mutate("style.visibility='visible'");
 await mutate("insertAdjacentHTML('afterend','<div style=\"position:fixed;inset:0;z-index:1000000\"></div>')");
 assert.equal(await surfaces.check(home,bar),null);
 console.log('Disabled, invisible and covered navigation rejected');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
