// Run with Electron. Only the two hidden windows created here may be crashed.
const {app,BrowserWindow,ipcMain}=require('electron');
const {surfaceRecovery,reloadSurface}=require('./electron/surface-recovery.cjs');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'galaxy-reload-'));
app.setPath('userData',profile);
process.on('uncaughtException',err=>{console.error(err);app.exit(1)});
app.disableHardwareAcceleration();
app.on('window-all-closed',()=>{});
const wait=require('node:timers/promises').setTimeout;
for(const [name,value] of Object.entries({'ui-locale-read':'ru','android-shell:get-apps':[],
  'android-shell:read-theme':null,'android-shell:dock':[],'android-shell:get-os-state':{},
  'android-shell:preferences':null,'android-shell:notice-repeat':null,'android-shell:key-layout':{auto:false}}))
  ipcMain.handle(name,()=>value);
async function test(hash){
  const win=new BrowserWindow({show:false,width:1200,height:hash==='bar'?48:752,frame:false,
    webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true,
      preload:path.join(__dirname,'electron/preload.cjs')}});
  const wc=win.webContents;
  const selector=hash==='bar'?'.bar .navigation button':'.screen .status';
  const verify=()=>wc.executeJavaScript('!!window.androidShell && !!document.querySelector('+JSON.stringify(selector)+')');
  const load=()=>win.loadFile(path.join(__dirname,'dist/index.html'),{hash});
  console.log(hash,"loading");await load();
  for(let n=0;n<40&&!await verify();n++)await wait(100);
  assert(await verify());
  const original=wc.getOSProcessId();
  const start=Date.now();
  let restored=false,failed=false;
  surfaceRecovery(win,{load:()=>reloadSurface(win,path.join(__dirname,'dist/index.html'),hash),verify,fail:()=>{failed=true},log:text=>{if(text==='surface restored')restored=true}});
  wc.forcefullyCrashRenderer();
  for(let i=0;i<170&&!restored&&!failed;i++)await wait(100);
  assert(restored&&!failed);assert.notEqual(wc.getOSProcessId(),original);
  assert(await verify());
  console.log('OK',hash,'renderer restored in',Date.now()-start,'ms');
  restored=false;
  await wait(500);await wc.executeJavaScript("document.getElementById('root').replaceChildren()");
  for(let i=0;i<60&&!restored&&!failed;i++)await wait(100);
  assert(restored&&!failed,'empty UI should trigger recovery');
  assert(await verify());
  console.log('OK',hash,'empty UI restored');
  win.destroy();
}
app.whenReady().then(async()=>{
  await test('desktop');await test('bar');app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
