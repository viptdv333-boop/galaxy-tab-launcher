// Run with Electron on Windows after building. Requires Python 3 on PATH.
// Opens an isolated window. Launches are recorded, never handed to Windows.
const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
const send=require('node:util').promisify(require('node:child_process').execFile);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'galaxy-input-'));
app.setPath('userData',dir);
const launches=[];
const pages=Array.from({length:6},(_,n)=>Array.from({length:24},(_,i)=>'item'+(24*n+i)));
const apps=pages.flat().map(id=>({id,name:'App '+id,appKey:id}));
ipcMain.handle('ui-locale-read',()=> 'ru');
for(const [key,value] of Object.entries({'get-apps':apps,'get-os-state':{},'key-layout':{auto:false},
    'read-theme':'dark','notice-repeat':null,preferences:null,dock:[],workspace:0,windows:[]})){
  ipcMain.handle('android-shell:'+key,()=>value);
}
ipcMain.handle('android-shell:launch-app',(_,id)=>{launches.push(id);return true});
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,frame:false,width:840,height:560,
    webPreferences:{sandbox:true,contextIsolation:true,preload:path.join(__dirname,'electron/preload.cjs')}});
  const wc=win.webContents;
  const js=source=>wc.executeJavaScript(source);
  const load=()=>win.loadFile(path.join(__dirname,'dist/index.html'),{hash:'desktop'});
  await load();
  await wait(400);
  await js('localStorage.setItem("tablet.pages",'+JSON.stringify(JSON.stringify(pages))+');'+
    'localStorage.setItem("tablet.style",JSON.stringify({homeCols:6,homeRows:4}));true');
  await win.loadFile(path.join(__dirname,'dist/index.html'),{hash:'desktop',query:{init:'1'}});
  // Honor a hidden startup flag before showing the test window for real input.
  win.show();win.hide();win.show();win.maximize();win.focus();
  wc.focus();
  await wait(650);
  const handle=String(win.getNativeWindowHandle().readUInt32LE(0));
  async function keys(...tokens){
    await send('python',[path.join(__dirname,'verify-grid-input.py'),handle,...tokens],{windowsHide:true});
    await wait(310);
  }
  const focused=()=>js('document.activeElement?.dataset.app');
  assert.equal(await js("document.querySelectorAll('.screen>.pages button:not(.homeFinder)').length"),6);
  await keys('k39','p75','k40','p75','k13');
  assert.equal(await focused(),'item6');
  assert.deepEqual(launches,['item6']);
  await keys('k46');
  assert(await js("!!document.querySelector('[data-undo-home]') && !JSON.parse(localStorage.getItem('tablet.pages'))[0].includes('item6')"));
  assert.equal(await focused(),'item7');
  await js("document.querySelector('[data-undo-home]').click()");
  await wait(280);
  assert(await js("JSON.parse(localStorage.getItem('tablet.pages'))[0][6]==='item6'"));
  await js('document.activeElement.blur()');
  await keys('k39','p75','k37');
  assert.equal(await focused(),'item143');
  await keys('k39');assert.equal(await focused(),'item0');
  await js(`window.turns=[];window.wheelCount=0;addEventListener('wheel',()=>wheelCount++,true);
    const dots=document.querySelector('.screen>.pages');
    new MutationObserver(()=>turns.push(Array.from(dots.children).findIndex(e=>e.ariaCurrent==='page')))
      .observe(dots,{subtree:true,attributes:true,attributeFilter:['aria-current']});true`);
  const pulse=['h60','p12','h38','p12','h26','p12','h17','p12','h9','p12','h4'];
  await keys(...Array(6).fill([...pulse,'p220']).flat());
  assert(await js('wheelCount>0'),'No Windows wheel messages reached Chromium');
  assert.deepEqual(await js('turns'),[1,2,3,4,5,0]);
  const tail=Array.from({length:135},(_,i)=>['h'+Math.max(1,Math.round(80*Math.exp(-i/35))),'p10']).flat();
  await keys(...tail);
  await keys('h-70','p185','h-70','p185','h-70');
  assert.deepEqual(await js('turns.slice(6)'),[1,0,5,4]);
  wc.send('dex','apps');await wait(400);
  await keys('k39','p60','k39','p60','k40','p60','k38');
  const id=await focused();assert(id);
  await keys('k13');assert.deepEqual(launches,['item6',id]);
  console.log('OK: Windows key messages, Enter, Delete, undo, wrap, rapid wheel, inertia, reverse, drawer');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
