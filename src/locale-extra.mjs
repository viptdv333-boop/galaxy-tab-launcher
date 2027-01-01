// Labels added by the language selector, in the same order for each locale.
const labels=['Язык интерфейса','Языки Windows','Языки ввода Windows','Не удалось получить языки Windows','Клавиатура Windows','Язык ввода','Загрузка…','Как в Windows'];
const values={
  en:['Interface language','Windows languages','Windows input languages','Could not read Windows languages','Windows keyboard','Input language','Loading…'],
  fr:["Langue de l’interface",'Langues Windows',"Langues de saisie Windows",'Impossible de lire les langues Windows','Clavier Windows','Langue de saisie','Chargement…'],
  de:['Oberflächensprache','Windows-Sprachen','Windows-Eingabesprachen','Windows-Sprachen konnten nicht gelesen werden','Windows-Tastatur','Eingabesprache','Wird geladen…'],
  zh:['界面语言','Windows 语言','Windows 输入语言','无法读取 Windows 语言','Windows 键盘','输入语言','正在加载…'],
  it:["Lingua dell’interfaccia",'Lingue di Windows','Lingue di input di Windows','Impossibile leggere le lingue di Windows','Tastiera Windows','Lingua di input','Caricamento…'],
  mn:['Интерфэйсийн хэл','Windows-ийн хэлнүүд','Windows-ийн оролтын хэлнүүд','Windows-ийн хэлийг уншиж чадсангүй','Windows гар','Оролтын хэл','Ачаалж байна…'],
  es:['Idioma de la interfaz','Idiomas de Windows','Idiomas de entrada de Windows','No se pudieron leer los idiomas de Windows','Teclado de Windows','Idioma de entrada','Cargando…'],
  tr:['Arayüz dili','Windows dilleri','Windows giriş dilleri','Windows dilleri okunamadı','Windows klavyesi','Giriş dili','Yükleniyor…']
};
const system={en:'Use Windows language',fr:'Utiliser la langue de Windows',de:'Windows-Sprache verwenden',zh:'使用 Windows 语言',it:'Usa la lingua di Windows',mn:'Windows-ийн хэлийг ашиглах',es:'Usar el idioma de Windows',tr:'Windows dilini kullan'};
for(const [code,text] of Object.entries(system))values[code].push(text);
const powerLabels=['Идёт зарядка','Подключено питание','Питание от сети','Питание от батареи','Источник питания неизвестен'];
const power={
  en:['Charging','Plugged in','AC power','On battery','Power source unknown'],
  fr:['En charge','Branché sur secteur','Alimentation secteur','Sur batterie',"Source d’alimentation inconnue"],
  de:['Wird geladen','Netzteil angeschlossen','Netzbetrieb','Akkubetrieb','Stromquelle unbekannt'],
  zh:['正在充电','已接通电源','交流供电','使用电池','电源状态未知'],
  it:['In carica','Alimentazione collegata','Alimentazione di rete','Alimentazione a batteria','Fonte di alimentazione sconosciuta'],
  mn:['Цэнэглэж байна','Тэжээлд холбогдсон','Сүлжээний тэжээл','Батерейгаар ажиллаж байна','Тэжээлийн эх үүсвэр тодорхойгүй'],
  es:['Cargando','Conectado a la corriente','Alimentación de red','Con batería','Fuente de alimentación desconocida'],
  tr:['Şarj oluyor','Güce bağlı','Şebeke gücü','Pilden çalışıyor','Güç kaynağı bilinmiyor']
};
const batteryName={en:'Battery',fr:'Batterie',de:'Akku',zh:'电池',it:'Batteria',mn:'Зай',es:'Batería',tr:'Pil'};
const fileActions={
  'Закрыть приложение':['Close app','Fermer l’application','App schließen','关闭应用','Chiudi app','Аппыг хаах','Cerrar aplicación','Uygulamayı kapat'],
  'Закрыть все окна':['Close all windows','Fermer toutes les fenêtres','Alle Fenster schließen','关闭所有窗口','Chiudi tutte le finestre','Бүх цонхыг хаах','Cerrar todas las ventanas','Tüm pencereleri kapat'],
  'Запуск от имени администратора':['Run as administrator','Exécuter en tant qu’administrateur','Als Administrator ausführen','以管理员身份运行','Esegui come amministratore','Администраторын эрхээр ажиллуулах','Ejecutar como administrador','Yönetici olarak çalıştır'],
  'Открыть':['Open','Ouvrir','Öffnen','打开','Apri','Нээх','Abrir','Aç'],
  'Открыть с помощью':['Open with','Ouvrir avec','Öffnen mit','打开方式','Apri con','Программаар нээх','Abrir con','Birlikte aç'],
  'Блокнот':['Notepad','Bloc-notes','Editor','记事本','Blocco note','Тэмдэглэлийн дэвтэр','Bloc de notas','Not Defteri'],
  'Выбрать приложение Windows':['Choose a Windows app','Choisir une application Windows','Windows-App auswählen','选择 Windows 应用','Scegli un’app di Windows','Windows программ сонгох','Elegir una aplicación de Windows','Windows uygulaması seç'],
  'Закрепить на рабочем столе':['Pin to Home screen','Épingler sur l’écran d’accueil','An Startbildschirm anheften','固定到主屏幕','Aggiungi alla schermata Home','Үндсэн дэлгэцэд бэхлэх','Fijar en la pantalla de inicio','Ana ekrana sabitle']
};
const fileLocales=['en','fr','de','zh','it','mn','es','tr'];
export function extra(locale,key){
  if(Object.hasOwn(fileActions,key))return fileActions[key][fileLocales.indexOf(locale)];
  if(key==='Батарея')return batteryName[locale];
  const i=labels.indexOf(key);if(i>=0)return values[locale]?.[i];
  const p=powerLabels.indexOf(key);return p<0?undefined:power[locale]?.[p];
}
