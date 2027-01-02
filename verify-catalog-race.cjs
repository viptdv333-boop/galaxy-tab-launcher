const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/electron/main.cjs','utf8');
const code=src.slice(src.indexOf('function refresh(){'),src.indexOf('const windowsWalls='));
let release,ready;
const paused=new Promise(r=>ready=r);
let apps=[{id:'a'}],passes=0;
const registered={key:'sample',hive:'CurrentUser',view:'Registry64'};
const {registrationId}=require('./electron/app-inventory.cjs');
let inventory=[registered];
const events=[],scope={reconcileRemoved(){},closing:false,signature:'',refreshing:null,refreshAgain:false,extra:{},pack:{},catalog:[],require:key=>{
    if(key==='./uninstall-windows.cjs')return {inventory:async()=>inventory};
    if(key==='./app-inventory.cjs')return {registrationId};
    if(key==='./uninstall-target.cjs')return {resolve:()=>null};
    if(key==='fs')return {writeFile(){}};
    throw Error(key);
  },cachedIcons:'fake',preferences:{appsChanged(){}},BrowserWindow:{getAllWindows:()=>[]},registeredPrograms:null,
  findApp(id){return scope.catalog.find(row=>row.id===id)},
  publish(all){scope.catalog=all},desktop:{isDestroyed:()=>false,webContents:{send:(name,value)=>events.push(value.catalog.map(a=>a.id))}},
  discover:{merge:items=>items,additional:async()=>[],storeApps:async()=>[],shortcuts:()=>{passes++;return apps.slice()},extract:async items=>{
    if(passes===1){ready();await new Promise(r=>release=r);}
    return items.map(()=> 'mock');
  }}};
vm.runInNewContext(code,scope);
(async()=>{
  const first=scope.refresh();await paused;
  apps.push({id:'b'});const second=scope.refresh();scope.refresh();
  assert.equal(passes,1);release();await Promise.all([first,second]);
  assert.equal(passes,2);
  assert.deepEqual(JSON.parse(JSON.stringify(events)),[['a'],['a','b']]);
  await scope.refresh();assert.equal(events.length,2);
  assert(scope.registeredPrograms.has(registrationId(registered)));
  inventory=[];await scope.refresh();assert.equal(scope.registeredPrograms.size,0);
  assert.equal(events.length,2);
  apps.pop();await scope.refresh();assert.deepEqual(Array.from(events[2]),['a']);
  inventory=null;await scope.refresh();assert.equal(scope.registeredPrograms,null);
  console.log('OK registry checked with unchanged shortcuts, removal published, unavailable inventory distinguished');
  console.log('OK app installed mid-refresh, one follow-up for concurrent notifications, no duplicate event');
})().catch(e=>{console.error(e);process.exitCode=1});
