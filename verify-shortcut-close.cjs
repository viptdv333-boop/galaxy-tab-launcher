// Use touch input on an isolated profile, without switching the desktop or starting user applications.
const {app,BrowserWindow,ipcMain}=require('electron');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shortcut-close-'));
app.setPath('userData',path.join(dir,'profile'));app.disableHardwareAcceleration();
const wait=ms=>new Promise(r=>setTimeout(r,ms)),calls=[];
const apps=['files','settings','calc','mail','browser'].map((id,i)=>({id,name:['Мои файлы','Настройки','Калькулятор','Почта','Браузер'][i]}));
apps[3].removable=true;
const a={id:'100-2',windowToken:'a'.repeat(64),appKey:'mail',minimized:true};
const b={id:'101-3',windowToken:'b'.repeat(64),appKey:'mail'};
const c={id:'102-4',windowToken:'c'.repeat(64),appKey:'browser'};
let live=[a,c],sent=[];
ipcMain.handle('ui-locale-read',()=> 'ru');
const entries={windows:()=>live,'close-windows':(_,ids,scope,tokens)=>{sent.push([ids,tokens]);return ids},preferences:()=>null,'notice-repeat':()=>null,'key-layout':()=>({auto:false}),'get-apps':()=>apps,'read-theme':()=>null,dock:()=>[],'get-os-state':()=>({wifi:true,batteryPercent:76,acConnected:false}),
 'open-settings':(_,key)=>calls.push(key),'launch-app':(_,key)=>calls.push(key)};
for(const [key,fn] of Object.entries(entries))ipcMain.handle('android-shell:'+key,fn);
app.whenReady().then(async()=>{
 console.log(dir);
 const w=new BrowserWindow({show:false,frame:false,width:1200,height:752,webPreferences:{offscreen:true,backgroundThrottling:false,contextIsolation:true,sandbox:true,preload:path.join(__dirname,'electron/preload.cjs')}});
 const wc=w.webContents,js=code=>wc.executeJavaScript(code);
 wc.on('console-message',d=>{if(d.level==='error')console.log(d.message)});
 const save=async name=>fs.writeFileSync(path.join(dir,name+'.png'),(await wc.capturePage()).toPNG());
 const load=async()=>{await w.loadFile(path.join(__dirname,'dist/index.html'));await wait(500)};
 await load();
 if(process.argv.includes('--light'))await js("localStorage.setItem('tablet.theme','light')");
 const initial=[['files','settings','mail'],['calc'],['browser']].map(p=>p.concat(Array(24-p.length).fill(null)));
 await js("localStorage.setItem('tablet.pages',JSON.stringify("+JSON.stringify(initial)+"));localStorage.setItem('tablet.style',JSON.stringify({homeCols:6,homeRows:4,drawerCols:5,drawerRows:6}))");
 await load();
 wc.debugger.attach('1.3');
 const has=sel=>js('!!document.querySelector('+JSON.stringify(sel)+')');
 const back=async()=>{wc.send('dex','back');await wait(260)};
 const main=async()=>{wc.send('dex','home');await wait(310)};
 const gesture=async(selector,hold=65,dx=0,dy=0)=>{
   const pos=await js(`(()=>{const n=document.querySelector('${selector}');if(!n)return null;
     n.scrollIntoView({block:'nearest'});const b=n.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()`);
   if(!pos){await save('failure');console.log('DOM:',await js("document.body.innerText.slice(-150)"));}
   assert(pos,selector);
   const hit=await js(`document.elementFromPoint(${pos.x},${pos.y})?.closest('${selector}')!=null`);
   assert(hit,'touch target obstructed: '+selector);
   const point=(type,t)=>wc.debugger.sendCommand('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:pos.x+dx*t,y:pos.y+dy*t}]});
   await point('touchStart',0);await wait(hold);
   if(dx||dy)for(let i=1;i<=7;i++){await wait(16);await point('touchMove',i/7)}
   await point('touchEnd');await wait(230);
 };

 const tile=id=>'.appPages [aria-hidden=false] [data-app="'+id+'"]';
 const drawer=async()=>{wc.send('dex','apps');await wait(360);assert(await has('.drawerMore'));};

 const badges=async()=>{wc.send('dex',{badges:[{appKey:'mail',name:'Почта',count:2}]});await wait(180)};
 const home='.slide[aria-hidden=false] [data-app="mail"]';

 const btn='[data-close-app]';
 await badges();await gesture(home,690);
 const bounds=await js(`Array.from(document.querySelectorAll('.menu button:not(.shortcutHead button)'),x=>x.getBoundingClientRect()).map(r=>[r.x,r.y,r.bottom])`);
 assert(bounds.length>=6);
 const actions=bounds;
 for(let i=1;i<actions.length;i++)assert(actions[i][1]>=actions[i-1][2]-1,'actions must be stacked');
 await save('close');
 assert(await has(btn));
 await gesture(btn);
 assert.deepEqual(sent,[[[a.id],[a.windowToken]]]);assert(!await has('.menu'));
 live=[b,a,c];await drawer();await gesture(tile('mail'),680);
 await gesture(btn);assert.equal(sent.length,1);assert(await has(btn));
 await gesture(btn);assert.deepEqual(sent[1],[[b.id,a.id],[b.windowToken,a.windowToken]]);
 await main();
 live=[a,c];await gesture(home,690);
 live=[{...a,windowToken:'f'.repeat(64)},c];await gesture(btn);assert.equal(sent.length,2);
 live=[c];await gesture(home,690);assert(!await has(btn));
 await back();await js("localStorage.setItem('tablet.keptWindows',JSON.stringify(['a'.repeat(64)]))");
 live=[a,b,c];await load();await wait(460);await gesture(home,690);await gesture(btn);
 assert.deepEqual(sent[2],[[b.id],[b.windowToken]]);
 console.log('PASS: Home, drawer, minimized, multi, stale token, not running, protected and unrelated');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
