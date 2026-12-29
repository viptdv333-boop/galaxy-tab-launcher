export const intervals=[3,5,10,15];
export function repeatPrefs(raw){
  const selected=Array.isArray(raw?.selected)?raw.selected:[];
  return {enabled:raw?.enabled===true,sound:raw?.sound===true,
    interval:intervals.includes(raw?.interval)?raw.interval:3,
    selected:[...new Set(selected.filter(id=>typeof id==='string'&&/^[0-9a-f]{20}$/.test(id)))]};
}
export function floatPrefs(raw){
  const {enabled,selected}=repeatPrefs(raw);
  return {enabled,selected};
}
export function repeatOptions(raw,quiet,hidden){
  const p=repeatPrefs(raw),session=quiet.focus?.current;
  return {...p,paused:!!quiet.active||!!(session?.phase==='work'&&!session.paused),hidden:[...hidden]};
}
