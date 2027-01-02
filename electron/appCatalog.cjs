const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const catalogPath = path.join(__dirname, 'start-menu-catalog.json');
let catalog = [];

try {
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8').replace(/^\uFEFF/, ''));
  catalog = (Array.isArray(raw) ? raw : []).map((entry) => ({
    ...entry,
    id: crypto.createHash('sha256').update(entry.source).digest('hex').slice(0, 16),
  }));
} catch {
  catalog = [];
}

const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
catalog.unshift(
  { id:'files', name:'Мои файлы', target:path.join(system,'..','explorer.exe'), arguments:'shell:MyComputerFolder' },
  { id:'calc', name:'Калькулятор', target:path.join(system,'calc.exe') },
  { id:'settings', name:'Настройки' }
);
function listApps() {
  return catalog.filter(item => item.id === 'settings' ||
    (item.target && path.extname(item.target).toLowerCase() === '.exe' && fs.existsSync(item.target)))
    .map(({ id, name, target }) => ({ id, name, target }));
}
function replaceApps(entries){
  catalog=[...catalog.slice(0,3),...entries];
  return catalog;
}
function findApp(id){return catalog.find(item=>item.id===id);}

function parseArguments(input) {
  if (!input) return [];
  const args = [];
  let current = '';
  let quoted = false;
  for (const char of input) {
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === ' ' && !quoted) {
      if (current) {
        args.push(current);
        current = '';
      }
      continue;
    }
    current += char;
  }
  if (current) args.push(current);
  return args;
}

async function launchApp(id,packages) {
  if (typeof id !== 'string') return false;
  if (id === 'settings') {
    await require('electron').shell.openExternal('ms-settings:');
    return true;
  }
  const entry = catalog.find((item) => item.id === id);
  if(entry?.steam&&/^\d+$/.test(entry.steam)){
    await require('electron').shell.openExternal('steam://rungameid/'+entry.steam);return true;
  }
  if(id==='calc'||entry?.aumid)return !!packages&&packages.open(entry);
  if(entry?.source&&fs.existsSync(entry.source))return !(await require('electron').shell.openPath(entry.source));
  if(entry?.origin&&/^[A-Z]:\\.*[.]exe$/i.test(entry.target)&&fs.existsSync(entry.target))
    return !(await require('electron').shell.openPath(entry.target));
  if (!entry || path.extname(entry.target).toLowerCase() !== '.exe') return false;
  const cwd = entry.workingDirectory || path.dirname(entry.target);
  if (!fs.existsSync(cwd) || !fs.existsSync(entry.target)) return false;
  try {
    const child = spawn(entry.target, parseArguments(entry.arguments), {
      cwd,
      detached: true,
      stdio: 'ignore',
    });
    return new Promise(resolve => {
      child.once('error', () => resolve(false));
      child.once('spawn', () => { child.unref(); resolve(true); });
    });
  } catch {
    return false;
  }
}

module.exports = { listApps, launchApp,replaceApps,findApp };
