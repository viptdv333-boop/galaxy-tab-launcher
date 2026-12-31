// Isolated renderer regression checks for catalog updates during navigation.
const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'galaxy-refresh-')));
app.disableHardwareAcceleration();
const apps=Array.from({length:96},(_,n)=>({id:'app'+n,name:'App '+n}));
const started=[];
let delayed,release;
ipcMain.handle('ui-locale-read',()=> 'ru');
ipcMain.handle('android-shell:get-apps',()=>delayed||apps);
ipcMain.handle('android-shell:launch-app',(_,id)=>{started.push(id);return true});
for(const [key,value] of Object.entries({'get-os-state':{},'key-layout':{auto:false},
    'read-theme':'dark','notice-repeat':null,preferences:null,dock:[],workspace:0,windows:[]})){
  ipcMain.handle('android-shell:'+key,()=>value);
}
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,frame:false,width:1200,height:752,
    webPreferences:{sandbox:true,contextIsolation:true,preload:path.join(__dirname,'electron/preload.cjs'),
      offscreen:true,backgroundThrottling:false}});
  const wc=win.webContents,js=source=>wc.executeJavaScript(source);
  const load=async n=>{
    await win.loadFile(path.join(__dirname,'dist/index.html'),{hash:'desktop',query:{n:String(n)}});
    await wait(500);
  };
  const key=async (key,code=key,ctrl=false)=>{
    await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",'+
      JSON.stringify({key,code,ctrlKey:ctrl,bubbles:true,cancelable:true})+'))');
    await wait(140);
  };
  const refresh=async list=>{wc.send('dex',{catalog:list});await wait(280)};
  await load(0);
  await js("localStorage.setItem('tablet.pages',JSON.stringify([['app0',null,'app1'],['app2'],['app3']].map(p=>p.concat(Array(24-p.length).fill(null)))));localStorage.setItem('tablet.style',JSON.stringify({homeCols:6,homeRows:4}));true");
  await load(1);
  const exists=sel=>js("!!document.querySelector("+JSON.stringify(sel)+")");
  const page=()=>js("document.querySelector('.pages button[aria-current]')?.ariaLabel");
  const marker=()=>js("document.activeElement.dataset.app");
  const errors=[];
  function check(ok,title){console.log(ok?'OK':'FAIL',title);if(!ok)errors.push(title)}
  await key('ArrowRight');await key('ArrowRight');
  check(await marker()==='app1','skip empty cells');
  await key('Delete');
  check(await exists('[data-undo-home]'),'undo available after Delete');
  await refresh(apps.map(a=>({...a,icon:''})));
  check(await exists('[data-undo-home]'),'undo survives catalog refresh');
  await key('z','KeyZ',true);
  check(await exists('[data-cell="2"] [data-app="app1"]'),'Ctrl+Z restores exact cell');
  await key('PageUp');
  check(await page()==='Страница 3','wrap backwards');
  await key('PageDown');
  check(await page()==='Страница 1','wrap forwards');
  wc.send('dex','apps');await wait(320);
  await js("document.querySelector('.catalog .pages button:nth-child(2)').click()");
  await wait(280);
  const previous=await page();
  assert.equal(previous,'Страница 2');
  await refresh(apps);
  check(await page()===previous,'stay on drawer page when a scan finishes');
  await js("document.querySelector('.catalog input').focus()");
  await key('ArrowLeft');await key('Delete');await key('PageDown');
  check(await js("document.activeElement.matches('input')")&&await page()===previous,'editing keys stay in search');
  await key('ArrowDown');
  const id=await marker();await key('Enter');
  check(!!id&&started.length===1&&started[0]===id,'move from search and launch only selected result');
  delayed=new Promise(resolve=>{release=resolve});
  await load(2);
  await refresh([...apps,{id:'fresh',name:'Fresh'}]);
  release(apps);await wait(320);
  check(await exists('.homePages [data-app="fresh"]'),'late initial response cannot replace newer catalog');
  delayed=null;
  await js("localStorage.setItem('tablet.home','1.5')");
  await load(3);await key('ArrowRight');
  check(await marker()==='app0','invalid saved home index falls back to first page');
  await js("localStorage.setItem('tablet.pages',JSON.stringify('bad'));localStorage.setItem('tablet.home','999')");
  await load(4);
  check(await exists('.homePages [data-cell]'),'invalid layout does not crash desktop');
  const folder={id:'folder:test',name:'Folder',color:2,members:apps.slice(0,14).map(a=>a.id)};
  const layout=[[folder,...Array(23).fill(null)]];
  await js("localStorage.setItem('tablet.pages',JSON.stringify("+JSON.stringify(layout)+"));"+
    "localStorage.setItem('tablet.style',JSON.stringify({homeCols:6,homeRows:4,locked:true}))");
  await load(5);await key('ArrowRight');await key('Delete');
  const readPages=()=>js("JSON.parse(localStorage.getItem('tablet.pages'))");
  check((await readPages())[0][0]?.id===folder.id&&!await exists('[data-undo-home]'),'locked layout rejects deletion');
  await key('Enter');await wait(250);
  check(await exists('.folderGrid'),'Enter opens the folder');
  await key('ArrowRight');
  check(await marker()==='app0','first folder shortcut receives keyboard focus');
  await key('ArrowLeft');await wait(240);
  check(await marker()==='app13','move backwards to the final folder page');
  await key('ArrowRight');await wait(240);
  check(await marker()==='app0','return to first folder page');
  await key('Delete');
  check((await readPages())[0][0]?.members.length===14,'Delete cannot erase a folder from inside');
  await key('Enter');
  check(started.length===2&&started[1]==='app0','launch selected folder item exactly once');
  assert.deepEqual(errors,[]);
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
