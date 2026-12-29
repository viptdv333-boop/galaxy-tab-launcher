// A real app process gives Settings the same native touch caption, splitting,
// previews and ordinary close path as other applications. Only named requests
// are accepted over the private parent/child channel.
const {spawn}=require('node:child_process');
const path=require('node:path');
module.exports=function preferences({profile,dispatch,place,focus,changed,report,timing,files=false,activity}){
  let child,opening,id='',stopped=false,palette,typography;
  const send=(proc,data)=>{if(proc?.connected)proc.send(data,()=>{})};
  const handles=new Set();
  let waiting;
  function another(){
    if(!files||stopped||waiting||!child?.connected||!id)return Promise.resolve(false);
    return new Promise(resolve=>{
      const timer=setTimeout(()=>waiting?.(false),12000);
      waiting=ok=>{clearTimeout(timer);waiting=null;resolve(ok)};
      send(child,{another:true});
    });
  }
  function open(){
    if(stopped)return Promise.resolve(false);
    if(opening)return opening;
    if(child&&id)return focus(id);
    opening=new Promise(resolve=>{
      const proc=child=spawn(process.execPath,[path.join(__dirname,files?'files-app.cjs':'preferences-app.cjs'),path.join(profile,files?'TabletFiles':'TabletSettings')],
        {stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
      const timer=setTimeout(()=>{if(child===proc){report('timeout');proc.disconnect();finish(false)}},12500);
      function finish(ok){clearTimeout(timer);resolve(ok)}
      function ended(){
        if(child===proc){id='';child=null;handles.clear();activity?.clear();waiting?.(false);changed();}
        finish(false);
      }
      proc.once('error',ended);proc.once('exit',ended);proc.once('disconnect',ended);
      proc.on('message',async msg=>{
        if(child!==proc||!msg||stopped)return;
        if(files&&msg.activity){
          const key=msg.handle+'-'+proc.pid;
          if(handles.has(key))activity?.receive(key,msg.activity);
          return;
        }
        if(files&&msg.removed){
          const gone=msg.removed+'-'+proc.pid;
          if(handles.delete(gone)){
            activity?.clear(gone);
            if(id===gone)id=[...handles].at(-1)||'';
            changed();
          }
          return;
        }
        if(files&&msg.active){
          const next=msg.active+'-'+proc.pid;
          if(handles.has(next))id=next;
          return;
        }
        if(files&&msg.refused){waiting?.(false);return}
        if((!id||files)&&/^\d+$/.test(msg.handle)){
          const token=msg.handle+'-'+proc.pid;
          if(handles.has(token))return;
          const beside=files&&handles.has(msg.beside+'-'+proc.pid)?msg.beside+'-'+proc.pid:null;
          handles.add(token);id=token;
          const to=files?{handle:msg.handle}:{};
          if(timing)send(proc,{touchTiming:timing(),...to});
          if(palette)send(proc,{palette,...to});
          if(typography)send(proc,{typography,...to});
          if(files&&msg.another){waiting?.(true);changed();return}
          try{
            if(!await place(token,beside)&&child===proc)send(proc,{fallback:true,handle:msg.handle});
            if(child!==proc)return;
            if(!await focus(token))send(proc,{raise:true,handle:msg.handle});
            changed();finish(true);
          }catch{send(proc,{fallback:true,handle:msg.handle});finish(true)}
        }else if(Number.isSafeInteger(msg.seq)&&Array.isArray(msg.args)){
          let answer=null;
          try{answer=await dispatch(proc,msg.method,...msg.args)}catch{report('request failed '+msg.method)}
          send(proc,{seq:msg.seq,answer:answer??null});
        }
      });
    }).finally(()=>{opening=null});
    return opening;
  }
  async function reveal(key){
    if(!await open()||!child?.connected)return false;
    send(child,{findSetting:key});
    return true;
  }
  return {open,another,reveal,
    activityCommand:(token,action)=>files&&!stopped&&child?.connected?
      activity?.command(token,action,msg=>send(child,msg)):false,
    directory:async directory=>{
      if(!files||!await open()||!child?.connected)return false;
      send(child,{directory,handle:id.split("-")[0]});return true;
    },timingChanged:()=>{if(id&&timing)send(child,{touchTiming:timing()})},appsChanged:()=>{if(id)send(child,{appsChanged:true})},systemTarget:target=>{if(id)send(child,{systemTarget:target})},focusMode:(state,finished)=>{if(id)send(child,{focusMode:state,finished})},comfort:()=>{if(id)send(child,{comfort:true})},typography:value=>{typography=value;if(id)send(child,{typography})},palette:value=>{palette=value;if(id)send(child,{palette})},back:front=>{
      if(!handles.has(front)||!child?.connected)return false;
      send(child,{back:true,handle:front.split("-")[0]});return true;
    },resume:()=>id?focus(id):false,owns:w=>handles.has(w.id),theme:value=>send(child,{theme:value}),keyAuto:value=>send(child,{keyAuto:value}),
    stop(){stopped=true;if(child?.connected)child.disconnect();}};
};
