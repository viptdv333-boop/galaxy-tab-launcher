import React from 'react';
export default function BatteryIndicator({level,charging=false,ac=false,open}){
  if(level==null)return <span className={'batteryIndicator'+(ac?' charging':'')}
    title={ac?'Питание от сети · уровень заряда неизвестен':'Уровень батареи недоступен'}
    aria-label={ac?'Питание от сети · уровень заряда неизвестен':'Уровень батареи недоступен'}>
    <svg width="25" height="15" viewBox="0 0 25 15" aria-hidden="true">
      <rect x="1" y="2" width="20" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4"/>
      <path d="M23 5v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      {ac&&<path d="M13 0 8 8h4l-1 7 6-9h-4l2-6z" fill="#f5fff5" stroke="#23954a" strokeWidth=".8"/>}
    </svg></span>;
  if(!Number.isFinite(level)||level<0||level>100)return null;
  const Tag=open?'button':'span';
  return <Tag type={open?'button':undefined} className={'batteryIndicator'+(charging?' charging':'')} onClick={open}
    aria-label={`Батарея ${level}%${charging?' · Идёт зарядка':''}`} title={`${level}%${charging?' · Идёт зарядка':''}`}>
    <svg width="25" height="15" viewBox="0 0 25 15" aria-hidden="true">
      <rect x="1" y="2" width="20" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4"/>
      <path d="M23 5v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      <rect x="3" y="4" width={16*level/100} height="7" rx="1" fill={charging?'#49d17d':'currentColor'}/>
      {charging&&<path d="M13 0 8 8h4l-1 7 6-9h-4l2-6z" fill="#ffffff" stroke="#176b36" strokeWidth="1.2" strokeLinejoin="round"/>}
    </svg><span>{level}%</span>
  </Tag>;
}
