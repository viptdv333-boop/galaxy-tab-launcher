const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('smartNotices',{
  subscribe:fn=>{
    const receive=(_,value)=>fn(value);
    ipcRenderer.on('smart-items',receive);
    return ()=>ipcRenderer.removeListener('smart-items',receive);
  },
  shape:(revision,boxes)=>ipcRenderer.send('smart-shape',revision,boxes),
  act:(id,kind)=>ipcRenderer.invoke('smart-action',id,kind)
});
