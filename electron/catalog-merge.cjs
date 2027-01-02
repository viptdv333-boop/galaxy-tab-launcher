'use strict';
const path=require('node:path').win32;
const {createHash}=require('node:crypto');
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const fold=s=>s?.trim().toLowerCase()||'';
const stem=a=>fold(path.basename(a.target||'',path.extname(a.target||'')));
const generic=/^(?:app|application|start|launch|launcher|game|main|client|host|run|player|editor|electron|pythonw?|javaw?|cmd|powershell|pwsh|explorer|rundll32|wscript|cscript|mmc|control|mshta|browser|chrome_proxy|msedge_proxy|update|setup)$/;
function args(a){
  let s=(a.arguments||'').trim();
  if(/^(?:chrome|msedge|browser|brave)$/.test(stem(a))){
    s=s.replace(/(^|\s)--source-shortcut-location=(?:desktop|start-menu|taskbar)(?=\s|$)/gi,'').trim();
    if(/^https:\/\/browser\.yandex\.ru\/tools\/redirect\/alice\/\?from=[\w.-]+$/i.test(s))s=s.split('?')[0];
  }
  return s;
}
function keys(a){
  if(a.steam)return ['steam:'+a.steam];
  if(a.aumid){
    const id=fold(a.aumid);
    // Developer and Store builds can register the same application.
    return ['pkg:'+id,...(/^pythonsoftwarefoundation\.pythonmanager_[^!]+!py\.manager\.exe$/.test(id)?['pkg:python-manager']:[])];
  }
  const file=fold(a.target);
  if(!file)return ['id:'+a.id];
  const options=args(a),base=stem(a),out=['file:'+JSON.stringify([file,options])];
  if(!generic.test(base)&&base.length>2&&/\.exe$/i.test(file)){
    out.push('named:'+JSON.stringify([base,fold(a.name),options]));
    if(!options&&base.length>=4&&a.portable)out.push('copy:'+base);
  }
  return out;
}
function merge(rows){
  const index=new Map(),byStem=new Map(),out=[],named=new Map();
  const priority=a=>a.origin?3:a.portable?2:1;
  for(const row of [...rows].sort((a,b)=>priority(a)-priority(b))){
    const a={...row};
    const identities=keys(a);
    const base=stem(a);
    let prior=identities.map(k=>index.get(k)).find(Boolean);
    if(!prior&&a.origin==='registration'){
      prior=named.get(fold(a.name));
      if(!prior&&a.installDir)prior=out.find(x=>x.target&&fold(path.dirname(x.target))===fold(a.installDir)&&!args(x));
    }
    if(!prior&&a.origin&&!args(a)&&!generic.test(base)&&base.length>=4){
      const other=byStem.get(base);
      if(other&&(!args(other)||other.origin)&&
         (fold(other.name).includes(fold(a.name))||fold(other.name).includes(base)||fold(a.name).includes(base)))
        prior=other;
    }
    if(!prior){
      prior=a;out.push(a);
      named.set(fold(a.name),a);
      if(!args(a)&&base)byStem.set(base,a);
    }else if(prior.id!==a.id){
      prior.aliases=[...new Set([...(prior.aliases||[]),a.id,...(a.aliases||[])])];
    }
    for(const k of identities)index.set(k,prior);
  }
  // Different command lines (game, profile or GPU mode) must stay launchable.
  const names=new Set();
  for(const a of out){
    const label=a.name;
    let i=1;
    if(names.has(fold(a.name))&&/--[\w-]*gpu\b/i.test(args(a)))a.name=label+' (GPU)';
    while(names.has(fold(a.name)))a.name=label+' ('+(++i)+')';
    names.add(fold(a.name));
  }
  return out;
}
module.exports={merge,digest};
