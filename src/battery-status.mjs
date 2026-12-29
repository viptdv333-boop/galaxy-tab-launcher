export function batterySummary(data){
  if(!data||typeof data.present!=='boolean')return null;
  const level=data.present&&Number.isInteger(data.level)&&data.level>=0&&data.level<=100?data.level:null;
  const status=data.charging===true?'Идёт зарядка':data.ac===true?(data.present?'Подключено питание':'Питание от сети'):
    data.ac===false&&data.present?'Питание от батареи':'Источник питания неизвестен';
  return {level,status,charging:data.charging===true,present:data.present,ac:data.ac};
}
