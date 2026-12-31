const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'galaxy-locale-check-'));
process.env.GALAXY_SMOKE_PROFILE=dir;app.setPath('userData',dir);app.disableHardwareAcceleration();
require('./electron/locale-store.cjs')({app,BrowserWindow,ipcMain});
ipcMain.handle('android-shell:preferences',()=> 'Test');
ipcMain.handle('android-shell:read-theme',()=>null);
for(const name of ['controls','quick-state','key-layout'])ipcMain.handle('android-shell:'+name,()=>null);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
  const wins=[0,1].map(()=>new BrowserWindow({show:false,webPreferences:{contextIsolation:true,sandbox:true,preload:path.join(__dirname,'electron/preload.cjs')}}));
  try{
    for(const w of wins)await w.loadFile(path.join(__dirname,'dist/index.html'),{hash:'preferences'});
    const js=(i,s)=>wins[i].webContents.executeJavaScript(s);
    for(const code of (process.env.LOCALE_TEST_CODES||'ru,en,fr,de,zh,it,mn,es,tr').split(',')){
      assert.equal(await js(0,`window.androidShell.setLocale('${code}')`),true);
      await wait(180);
      assert.equal(await js(0,'document.documentElement.lang'),code);
      assert.equal(await js(1,'document.documentElement.lang'),code);
      assert.equal(fs.readFileSync(path.join(dir,'ui-language.txt'),'utf8'),code);
      const text=await js(0,"document.querySelector('.prefWindows')?.textContent");
      assert(text,'Settings page did not render');
      if(code!=='ru')assert.notEqual(text,'Параметры Windows');
    }
    assert.equal(await js(0,"window.androidShell.setLocale('invalid')"),false);
    await js(0,"document.querySelector('[data-page=general]').click()");await wait(120);
    await js(0,"document.querySelector('[data-setting=uiLanguage] button').click()");await wait(120);
    assert.equal(await js(0,"document.querySelectorAll('.inputPage [aria-pressed]').length"),10);
    assert.equal(await js(0,"window.androidShell.setLocale('system')"),true);
    assert.equal(fs.readFileSync(path.join(dir,'ui-language.txt'),'utf8'),'system');
    console.log('OK nine locales, persistence, cross-window updates and invalid selection');
  }finally{for(const w of wins)w.destroy();app.quit();}
}).catch(e=>{console.error(e);app.exit(1)});
