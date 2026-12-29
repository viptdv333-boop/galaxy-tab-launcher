// Shared by the renderer and the main process. System deep links inside Settings bypass this map.
const rows = new Set(['theme','mute','volume','brightness']);
const details = new Set(['apps','storage','memory','taskbar','holdDelay','actionTime','motions','screenshots','screenTimeout','battery','saver','vpn','sound','soundMixer','shortcuts','displays','wifi','bluetooth','hotspot','airplane','mouse','typing','network','devices','date','project','nightLight','display','notifications','focus','keyboard','darkSchedule','typography','noticeHistory','accessibility','orientation','privacy','location','webcam','microphone','accounts','updates','updateHistory']);
export const hasDetail = key => details.has(key);
details.add('uiLanguage');
export const localSetting = key => hasDetail(key) || rows.has(key);
export function quickTarget(key,source) {
  if (key==='zoom') return 'display';
  if (key==='display') return 'brightness';
  // Radio subpages use the system link for advanced pairing and connection options.
  if (key==='wifi'||key==='bluetooth') return source==='radio-details'?key:null;
  return localSetting(key) ? key : null;
}
