// Only action identifiers cross the IPC boundary. A saved action never contains a command or path.
export const tasks={
  capture:['Снимок экрана','Выделение области'],
  note:['Блокнот','Текстовые заметки'],
  mail:['Новое письмо','Outlook'],
  event:['Добавить событие','Календарь Outlook'],
  contact:['Новый контакт','Outlook'],
  todo:['Создать задачу','Outlook'],
  word:['Новый документ','Word'],
  slides:['Новая презентация','PowerPoint'],
  search:['Поиск','Приложения и настройки'],
  cast:['Второй дисплей','Подключение к экрану'],
  soundMixer:['Микшер громкости','Звук приложений'],
  battery:['Батарея','Заряд и расход энергии'],
  bluetooth:['Bluetooth','Выбор устройства'],
  wifi:['Wi-Fi','Выбор сети'],
  vpn:['VPN','Подключения'],
  shortcuts:['Сочетания клавиш','Команды DeX']
};
export const panelNames={apps:'Приложения',tasks:'Задачи'};
const defaults=['capture','note','mail','event','word','slides','search','soundMixer'];
const clean=(v,all,init)=>[...new Set((Array.isArray(v)?v:init).filter(k=>typeof k==='string'&&Object.hasOwn(all,k)))];
export function panels(data){
  const order=clean(data?.panels,panelNames,['apps','tasks']);
  return {panels:order.length?order:['apps'],tasks:clean(data?.tasks,tasks,defaults)};
}
