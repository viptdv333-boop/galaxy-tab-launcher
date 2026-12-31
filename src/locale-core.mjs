// Common controls, kept separately for consistent terminology.
const codes=['en','fr','de','zh','it','mn','es','tr'];
const labels={
  'Не удалось открыть клавиатуру Windows':['Could not open the Windows keyboard','Impossible d’ouvrir le clavier Windows','Die Windows-Tastatur konnte nicht geöffnet werden','无法打开 Windows 键盘','Impossibile aprire la tastiera di Windows','Windows гарыг нээж чадсангүй','No se pudo abrir el teclado de Windows','Windows klavyesi açılamadı'],
  'Настройки':['Settings','Paramètres','Einstellungen','设置','Impostazioni','Тохиргоо','Configuración','Ayarlar'],
  'Батарея':['Battery','Batterie','Akku','电池','Batteria','Зай','Batería','Pil'],
  'Обои и стиль':['Wallpaper and style','Fond d’écran et style','Hintergrund und Stil','壁纸和样式','Sfondo e stile','Дэлгэцийн зураг ба загвар','Fondo de pantalla y estilo','Duvar kâğıdı ve stil'],
  'Быстрые настройки':['Quick settings','Paramètres rapides','Schnelleinstellungen','快捷设置','Impostazioni rapide','Шуурхай тохиргоо','Ajustes rápidos','Hızlı ayarlar'],
  'Открыть быстрые настройки':['Open quick settings','Ouvrir les paramètres rapides','Schnelleinstellungen öffnen','打开快捷设置','Apri impostazioni rapide','Шуурхай тохиргоог нээх','Abrir ajustes rápidos','Hızlı ayarları aç'],
  'Уведомления':['Notifications','Notifications','Benachrichtigungen','通知','Notifiche','Мэдэгдэл','Notificaciones','Bildirimler'],
  'Ориентация экрана':['Screen orientation','Orientation de l’écran','Bildschirmausrichtung','屏幕方向','Orientamento schermo','Дэлгэцийн чиглэл','Orientación de pantalla','Ekran yönü'],
  'Энергосбережение':['Power saving','Économie d’énergie','Energiesparen','省电模式','Risparmio energetico','Эрчим хүч хэмнэх','Ahorro de energía','Güç tasarrufu'],
  'Режим полёта':['Airplane mode','Mode avion','Flugmodus','飞行模式','Modalità aereo','Нислэгийн горим','Modo avión','Uçak modu'],
  'Не беспокоить':['Do not disturb','Ne pas déranger','Nicht stören','请勿打扰','Non disturbare','Бүү саад бол','No molestar','Rahatsız etmeyin'],
  'Точка доступа':['Hotspot','Point d’accès','Hotspot','移动热点','Hotspot','Хандалтын цэг','Zona móvil','Erişim noktası'],
  'Второй дисплей':['Second display','Second écran','Zweiter Bildschirm','第二显示器','Secondo schermo','Хоёр дахь дэлгэц','Segunda pantalla','İkinci ekran'],
  'Без звука':['Mute','Muet','Stumm','静音','Silenzioso','Дуугүй','Silencio','Sessiz'],
  'Экранная клавиатура':['On-screen keyboard','Clavier visuel','Bildschirmtastatur','屏幕键盘','Tastiera a schermo','Дэлгэцийн гар','Teclado en pantalla','Ekran klavyesi'],
  'Яркость':['Brightness','Luminosité','Helligkeit','亮度','Luminosità','Гэрэлтүүлэг','Brillo','Parlaklık'],
  'Громкость':['Volume','Volume','Lautstärke','音量','Volume','Дууны хэмжээ','Volumen','Ses düzeyi'],
  'Рабочий стол':['Desktop','Bureau','Desktop','桌面','Desktop','Ажлын ширээ','Escritorio','Masaüstü'],
  'Главный экран':['Home screen','Écran d’accueil','Startbildschirm','主屏幕','Schermata iniziale','Үндсэн дэлгэц','Pantalla de inicio','Ana ekran'],
  'Назад':['Back','Retour','Zurück','返回','Indietro','Буцах','Atrás','Geri'],
  'Закрыть':['Close','Fermer','Schließen','关闭','Chiudi','Хаах','Cerrar','Kapat'],
  'Приложения':['Apps','Applications','Apps','应用','App','Аппууд','Aplicaciones','Uygulamalar'],
};
export function core(locale,key){const i=codes.indexOf(locale);return i<0?undefined:labels[key]?.[i]}
