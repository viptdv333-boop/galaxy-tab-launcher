const path = require('node:path');
const { execFile } = require('node:child_process');

const dllPath = path.join(__dirname, '..', 'native', 'OsInterop.dll');
const script = '$null = [Reflection.Assembly]::LoadFrom($env:OS_INTEROP_DLL); [OsInterop]::GetState()';

function getOsState() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', script], {
      env: { ...process.env, OS_INTEROP_DLL: dllPath },
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    }, (error, stdout) => {
      if (error) {
        resolve(null);
        return;
      }
      try {
        const state = JSON.parse(stdout.trim());
        resolve({
          wifi: Boolean(state.wifi),
          batteryPercent: typeof state.batteryPercent === 'number' ? state.batteryPercent : null,
          acConnected: Boolean(state.acConnected),
          charging: Boolean(state.charging),
        });
      } catch {
        resolve(null);
      }
    });
  });
}

module.exports = { getOsState };
