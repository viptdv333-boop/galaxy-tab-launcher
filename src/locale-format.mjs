let locale='ru';
export const formatLocale=()=>locale==='zh'?'zh-CN':locale;
export const setFormatLocale=code=>{locale=code};
