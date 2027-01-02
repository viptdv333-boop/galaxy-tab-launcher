const fs=require('node:fs');
const {resolve}=require('./uninstall-target.cjs');
const windows=require('./uninstall-windows.cjs');
function snapshot(plan){
  if(plan.kind==='package')return plan.full;
  const stat=fs.lstatSync(plan.file);
  if(!stat.isFile())throw Error('No uninstaller');
  return [stat.dev,stat.size,stat.birthtimeMs,stat.mtimeMs,stat.ino].join(':');
}
const identity=item=>item&&JSON.stringify([item.id,item.name,item.source,item.aumid,item.target,item.arguments,item.steam,!!item.desktopFile]);
module.exports=function uninstall({find,refresh,capture,show,recycle,inventory=windows.inventory,launch=windows.launch,stamp=snapshot,feedback}){
  let asking=false;
  const pending=new Set();
  return async (parent,app,modal)=>{
    const alive=modal?.alive||(()=>parent&&!parent.isDestroyed()&&parent.isVisible());
    const prompt=modal?.ask||show;
    if(!alive()||!app||asking||(!app.aumid&&!app.source&&!app.desktopFile&&!app.origin))return false;
    asking=true;
    const original=identity(app),family=app.aumid?.split('!')[0]||'';
    const resolveNow=async()=>resolve(app,await inventory(family,[app]));
    const problem=async detail=>{
      if(alive())await prompt(parent,{type:'info',title:'Удаление приложения',message:'«'+app.name+'»',detail,buttons:['Понятно'],defaultId:0,cancelId:0});
      return false;
    };
    try{
      // Re-read the desktop entry and verify the exact file before recycling.
      if(app.desktopFile&&app.portable&&!app.source&&!app.aumid&&/\.exe$/i.test(app.target)&&recycle){
        const plan={kind:'desktop-file',file:app.target},before=stamp(plan);
        if(identity(await find(app.id))!==original||!alive())return false;
        const choice=await prompt(parent,{type:'question',title:'Удалить файл',
          message:'Переместить файл «'+require('node:path').win32.basename(app.target)+'» в корзину?',
          detail:app.target+'\n\nУдалится только этот файл. Установленные программы останутся на месте. Если папка синхронизируется, изменение передастся на другие устройства.',
          buttons:['Отмена','В корзину'],defaultId:0,cancelId:0});
        if(choice.response!==1||!alive())return false;
        if(identity(await find(app.id))!==original||stamp(plan)!==before||!alive())
          return await problem('Файл изменился. Откройте меню заново.');
        try{await recycle(plan.file)}catch{return await problem('Не удалось переместить файл в корзину. Проверьте, не открыт ли он.')}
        await refresh(plan,app.id,{desktopFile:app.id,ids:new Set([app.id])});
        feedback('В корзине · '+app.name);
        return true;
      }
      const plan=await resolveNow();
      if(!alive())return false;
      if(!plan)return await problem('Для этого ярлыка не удалось однозначно определить программу удаления. Можно убрать только ярлык с главного экрана.');
      if(plan.blocked)return await problem('Windows запрещает удаление этого компонента.');
      const key=plan.full||[plan.hive,plan.view,plan.key].join('/');
      if(pending.has(key))return await problem('Удаление уже запущено.');
      const before=stamp(plan);
      const packaged=plan.kind==='package';
      const details=[plan.name!==app.name?'Ярлык «'+app.name+'»':'',plan.publisher,
        plan.version&&!plan.name.includes(plan.version)?'Версия '+plan.version:'',
        packaged?'Пакет '+plan.family:plan.kind==='msi'?'Установщик Windows':plan.file,
        packaged?'Приложение будет удалено из вашей учётной записи вместе с его локальными данными.'+
          (plan.shared?' Пакет содержит несколько компонентов. Они будут удалены вместе.':''):
          'Запустится программа удаления.'+(plan.hive==='LocalMachine'?' Установка общая для пользователей ПК.':''),
        'Сохраните работу перед удалением.'].filter(Boolean).join('\n');
      const choice=await prompt(parent,{type:'question',title:'Удаление приложения',
        message:'Удалить «'+plan.name+'»?',detail:details,buttons:['Отмена','Удалить'],defaultId:0,cancelId:0});
      if(choice.response!==1||!alive())return false;
      const verified=await resolveNow();
      const current=await find(app.id);
      if(!alive()||identity(current)!==original||JSON.stringify(plan)!==JSON.stringify(verified)||stamp(plan)!==before)
        return await problem('Сведения о программе изменились. Откройте меню заново.');
      const record=capture?.(verified,app);
      pending.add(key);
      // Release the dock popover immediately, including while an interactive
      // installer is waiting for the user in a separate window.
      Promise.resolve().then(()=>launch(verified)).catch(()=>false).then(async result=>{
        // A successful exit can mean the installer handed off to another process.
        // Reuse the catalog scan and check the exact registration, not a label.
        const state=await refresh(verified,app.id,result===true?record:null);
        if(result==='cancel')return;
        if(result!==true)return feedback('Не удалось удалить «'+app.name+'»');
        if(packaged||state?.registered===false&&!state.shortcut)return feedback('Удалено · '+app.name);
        if(state?.registered)return feedback('«'+app.name+'» пока остаётся в списке установленных приложений');
        feedback('Windows не подтвердила удаление «'+app.name+'»');
      }).catch(()=>feedback('Не удалось обновить список приложений'))
        .finally(()=>pending.delete(key));
      return true;
    }catch{return await problem('Не удалось проверить программу удаления. Приложение осталось на месте.')}
    finally{asking=false;}
  };
};
