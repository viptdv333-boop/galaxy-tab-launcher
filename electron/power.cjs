const path=require('node:path');
const options={
  signout:['Выход','Выйти из учётной записи?','Выйти',['/l']],
  restart:['Перезагрузка','Перезагрузить компьютер?','Перезагрузить',['/r','/t','0']],
  sleep:['Спящий режим','Перевести компьютер в спящий режим?','Продолжить',['suspend']],
  shutdown:['Выключение','Выключить компьютер?','Выключить',['/s','/t','0']]
};
module.exports=async function power(win,action,dialog,execFile){
  if(!Object.hasOwn(options,action)||win.confirmingPower||!win.isFocused())return false;
  const [title,message,label,args]=options[action];
  win.confirmingPower=true;
  try{
    const {response}=await dialog.showMessageBox(win,{
      type:'question',title,message,detail:action==='sleep'?'Открытые приложения останутся в памяти.':'Сохраните работу в открытых приложениях.',
      buttons:['Отмена',label],defaultId:0,cancelId:0,noLink:true
    });
    if(response!==1||win.isDestroyed())return false;
    const exe=action==='sleep'?path.join(__dirname,'../native/Sleep.exe'):path.join(process.env.SystemRoot,'System32','shutdown.exe');
    await new Promise((resolve,reject)=>execFile(exe,args,{windowsHide:true},err=>err?reject(err):resolve()));
    return true;
  }finally{win.confirmingPower=false;}
};
