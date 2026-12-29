const {pairKey,trioKey,decodePair}=require('../src/appPairs.mjs');
// Receive window identities only from the native split handle. Resolve before
// saving. A PID or title match alone is insufficient.
function fromDivider(parts,windows,key,canRepeat=()=>false){
  const [to,a,b,axis,size]=parts;
  if(!['dock','home','edge'].includes(to))return null;
  if(parts.length===8){
    const rows=parts.slice(1,4).map(id=>windows.find(w=>w.id===id));
    if(!rows.every(Boolean)||!parts.slice(6).every(n=>/^\d{3}$/.test(n)))return null;
    const ids=rows.map(w=>key(w));
    if(new Set(rows.map(w=>w.id)).size!==3||ids.some((k,i)=>ids.indexOf(k)!==i&&!canRepeat(k)))return null;
    return trioKey(ids,parts[4],parts[5],parts.slice(6).map(Number));
  }
  if(parts.length!==5||!/^\d{3}$/.test(size))return null;
  const one=windows.find(w=>w.id===a),two=windows.find(w=>w.id===b);
  if(!one||!two||a===b||key(one)===key(two)&&!canRepeat(key(one)))return null;
  return pairKey(key(one),key(two),axis,Number(size));
}
function createRestorer({list,key,known,memory,launch,canRepeat=()=>false,another,canonical=id=>id,activeDesk=()=>0,deskOf=()=>0,place,placeTrio,popup,focus,sleep,attempts=38}){
  let pending;
  // The list is ordered by recent activity, not by pane. Keep only live
  // identities in memory so switching focus cannot swap two browser windows.
  const pinned=new Map();
  const identities=rows=>rows.map(w=>w?.instance!=null?{id:w.id,instance:w.instance}:null);
  function remember(id,rows,desk=activeDesk()){
    const meta=decodePair(id);
    if(!meta||meta.keys.length!==rows.length)return;
    const slots=identities(rows);
    if(!slots.some(Boolean))return;
    // A single Files or browser pane can also have siblings. Keep its
    // binding even for a pair consisting of two different applications.
    const groups=pinned.get(id)||new Map();
    groups.delete(desk);groups.set(desk,slots);
    pinned.delete(id);pinned.set(id,groups);
    if(pinned.size>128)pinned.delete(pinned.keys().next().value);
    memory?.remember(id,desk,slots);
  }
  function drop(desk){
    if(pending?.desk===desk)cancel();
    for(const [id,group] of pinned){
      group.delete(desk);
      if(!group.size)pinned.delete(id);
    }
    memory?.drop(desk);
  }
  function cancel(){pending=null;}
  async function run(ticket,meta){
    const origin=focus(),started=new Set();
    meta={...meta,keys:meta.keys.map(canonical)};
    const repeat=meta.keys.filter((k,n)=>meta.keys.indexOf(k)!==n);
    if(!meta.keys.every(known)||repeat.length&&(!another||!repeat.every(k=>canRepeat(k))))return false;
    const groups=pinned.get(ticket.id);
    let slots=groups?.get(ticket.desk);
    for(let i=0;i<attempts;i++){
      const rows=await list();
      if(ticket!==pending||!Array.isArray(rows)||rows.failed||!meta.keys.every(known))return false;
      if(!slots){
        const restored=memory?.match(ticket.id,ticket.desk,rows);
        slots=restored?.some(Boolean)?identities(restored):Array.from(groups?.values()||[]).at(-1);
      }
      // Reserve all surviving slots before filling gaps. If the first window
      // was closed, the second one must stay in its own pane.
      const matched=meta.keys.map(()=>null),occupied=new Set();
      const fill=candidates=>{
        for(const exact of [true,false])for(const [n,k] of meta.keys.entries()){
          if(matched[n])continue;
          const slot=slots?.[n];
          if(exact&&!slot)continue;
          const w=candidates.find(w=>!occupied.has(w.id)&&
            (!exact||w.id===slot.id&&w.instance===slot.instance)&&key(w)===k);
          if(w){matched[n]=w;occupied.add(w.id)}
        }
      };
      if(ticket.desk)fill(rows.filter(w=>deskOf(w.id)===ticket.desk));
      fill(rows);
      slots=identities(matched);
      const live=matched.map(w=>w?.id);
      const foreground=focus();
      if(foreground&&foreground!==origin&&!live.includes(foreground)){
        // A different application was selected during startup.
        const owner=rows.find(w=>w.id===foreground);
        if(owner)return false;
      }
      if(live.length===1&&live[0])return popup(live[0]);
      if(live.every(Boolean)){
        const ok=await (live.length===3?placeTrio(live,meta):place(live[0],live[1],true,meta));
        if(ok&&ticket===pending)remember(ticket.id,matched,ticket.desk);
        return ok;
      }
      // Start at most one missing window per application at a time. Wait for
      // it to appear before asking a supported browser for the next one.
      const waiting=new Set();
      for(let n=0;n<meta.keys.length;n++){
        const k=meta.keys[n];
        if(live[n]||waiting.has(k))continue;
        waiting.add(k);
        if(started.has(n))continue;
        const extra=meta.keys.some((other,j)=>other===k&&live[j]);
        if(ticket!==pending||!known(k)||extra&&!canRepeat(k)||!await (extra?another:launch)(k))return false;
        started.add(n);
      }
      if(ticket!==pending)return false;
      await sleep(i<8?150:280);
    }
    return false;
  }
  function start(id,meta){
    if(!meta)return Promise.resolve(false);
    const desk=activeDesk();
    if(pending?.id===id&&pending.desk===desk)return pending.job;
    const ticket=pending={id,desk};
    ticket.job=run(ticket,meta).catch(()=>false).finally(()=>{if(ticket===pending)pending=null});
    return ticket.job;
  }
  const open=id=>start(id,decodePair(id));
  // Use the same launch, cancellation and foreground checks for transient
  // placements. Nothing is pinned or written to the home screen.
  function suggest(keys,side){
    if(!Array.isArray(keys)||!keys.every(k=>typeof k==='string'&&known(k)))return Promise.resolve(false);
    if(!side&&keys.length===1&&popup)return start('popup:'+keys[0],{keys});
    if(!['left','right','top','bottom'].includes(side)||keys.length!==2)return Promise.resolve(false);
    const [a,b]=side==='right'||side==='bottom'?[keys[1],keys[0]]:keys;
    const id=pairKey(a,b,side==='left'||side==='right'?'x':'y',500);
    // A drag from Recents deliberately targets the current windows.
    return start('suggest:'+id,decodePair(id));
  }
  return {open,cancel,suggest,remember,drop};
}
function createSaver({list,key,canRepeat,favorites,edge,notice,publish,send,remember}){
  const waiting=new Map();
  let serial=0;
  const finish=(ticket,message)=>{
    if(!waiting.has(ticket))return;
    clearTimeout(waiting.get(ticket).timer);
    waiting.delete(ticket);notice(message);
  };
  function confirm(ticket,status,page){
    if(['duplicate','saved'].includes(status)&&Number.isSafeInteger(page)&&page>=0){
      if(status==='saved')waiting.get(ticket)?.bind();
      finish(ticket,(status==='saved'?'Группа добавлена':'Группа уже есть')+' · Экран '+(page+1));
    }else finish(ticket,status==='locked'?'Расположение значков закреплено':'Не удалось добавить группу');
  }
  async function save(parts){
    const windows=await list();
    if(!Array.isArray(windows)||windows.failed)return notice('Не удалось проверить открытые окна');
    const id=fromDivider(parts,windows,key,canRepeat);
    const trio=parts.length===8;
    if(!id){
      const both=parts.slice(1,trio?4:3).map(id=>windows.find(w=>w.id===id));
      if(both.some(w=>!w))return notice('Одно из окон уже закрыто');
      if(both.some(w=>!key(w)))return notice('Для одного из окон не найдено приложение');
      return notice(trio?'Для группы нужны три разных приложения':'Для пары нужны два разных приложения');
    }
    if(favorites.tile(id)?.missing)return notice('Одно из приложений недоступно');
    const slots=parts.slice(1,trio?4:3).map(handle=>{
      const {id,instance}=windows.find(w=>w.id===handle);
      return {id,instance};
    });
    const bind=()=>remember?.(id,slots);
    if(parts[0]==='edge'){
      const {items}=edge.get();
      if(items.includes(id))return notice('Ярлык уже на панели Edge');
      if(items.length>=22)return notice('На панели Edge уже 22 ярлыка');
      if(!edge.update({items:[...items,id]}))return notice('Не удалось добавить на панель Edge');
      bind();return notice('Ярлык добавлен на панель Edge');
    }
    if(parts[0]==='dock'){
      const ids=favorites.list().map(w=>w.appKey);
      if(ids.includes(id))return notice('Группа уже в избранном');
      if(ids.length>=10)return notice('В избранном уже 10 значков');
      if(!favorites.set([...ids,id]))return notice('Не удалось сохранить группу');
      bind();publish();return notice('Группа добавлена в избранное');
    }
    const ticket=++serial;
    waiting.set(ticket,{bind,timer:setTimeout(()=>finish(ticket,'Главный экран не ответил'),4000)});
    try{send({savePair:id,ticket});}catch{finish(ticket,'Главный экран недоступен');}
  }
  return {save,confirm};
}
module.exports={fromDivider,createRestorer,createSaver};
