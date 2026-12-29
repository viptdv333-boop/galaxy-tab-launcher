// These pages edit the actual Home surface (including its current orientation,
// app layout and wallpaper), so Settings hands them to the desktop renderer.
const {noticeEntry}=require('../src/noticePages.mjs');
const pages=new Set(['appearance','palette','desktopSettings','nav','multi','hidden',
  'home','drawer','folder','homeMode']);
module.exports=key=>typeof key==='string'&&(pages.has(key)||!!noticeEntry(key));
