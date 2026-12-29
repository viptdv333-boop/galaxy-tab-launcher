const {app,BrowserWindow}=require('electron'),path=require('node:path'),fs=require('node:fs');
app.setPath('userData',fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dex-gear-')));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true}});
 await win.loadURL('about:blank');
 const glyph=require('react-dom/server').renderToStaticMarkup(require('react').createElement(require('lucide-react').Settings,{color:'white',size:70,x:13,y:13}));
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="24" fill="#30313a"/>'+glyph+'</svg>';
 const url="data:image/svg+xml;base64,"+Buffer.from(svg).toString('base64');
 const image=await win.webContents.executeJavaScript(`(async()=>{const im=new Image();im.src="${url}";await im.decode();const c=document.createElement('canvas');c.width=c.height=96;c.getContext('2d').drawImage(im,0,0);return c.toDataURL()})()`);
 fs.writeFileSync(path.join(__dirname,'settings.png'),Buffer.from(image.split(',')[1],'base64'));app.quit();
}).catch(err=>{console.error(err);app.exit(1)});