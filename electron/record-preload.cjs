const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('capture',{
  send:(key,value)=>ipcRenderer.invoke('galaxy-recorder',key,value),
  points:callback=>ipcRenderer.on('galaxy-recorder',(_,key,points)=>{if(key==='touch')callback(points)}),
  control:callback=>ipcRenderer.on('galaxy-recorder',(_,key,message)=>{if(key==='control')callback(message)}),
  stop:callback=>ipcRenderer.on('galaxy-recorder',(_,key)=>{if(key==='stop')callback()})
});