export const fonts=['Segoe UI','Arial','Verdana','Tahoma','Georgia','Trebuchet MS'];
export const sizes=[85,92,100,107,115,123,132,142];
export function typography(value){
  return {
    font:fonts.includes(value?.font)?value.font:fonts[0],
    fontSize:sizes.includes(value?.fontSize)?value.fontSize:100,
    bold:value?.bold===true
  };
}

export function applyText(prefs){
  const root=document.documentElement;
  const {font,fontSize,bold}=typography(prefs);
  root.style.setProperty('--typeScale',String(fontSize/100));
  root.style.setProperty('--typeWeight',bold?'700':'0');
  root.style.setProperty('--typeFace','"'+font+'","Segoe UI",sans-serif');
}
