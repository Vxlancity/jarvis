#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');
const { ROOT, loadConfig } = require('../lib/config');

const APP_NAME = 'JARVIS';
const LINUX_BROWSERS = [
  'chromium',
  'chromium-browser',
  'google-chrome',
  'google-chrome-stable',
  'microsoft-edge',
  'microsoft-edge-stable',
  'brave-browser',
  'vivaldi-stable'
];
const MAC_BROWSERS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
];

function findExecutable(name) {
  if (!name) return null;
  const pathVar = process.env.PATH || '';
  const dirs = pathVar.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? ['', ...String(process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)]
    : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const full = path.join(dir, name + ext);
      try {
        const st = fs.statSync(full);
        if (!st.isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(full, fs.constants.X_OK);
        return full;
      } catch { /* weiter suchen */ }
    }
  }
  return null;
}

function findBrowser() {
  if (process.platform === 'darwin') {
    for (const candidate of MAC_BROWSERS) {
      try {
        if (fs.statSync(candidate).isFile()) return { kind: 'mac-app', cmd: candidate };
      } catch { /* weiter suchen */ }
    }
    return null;
  }
  for (const name of LINUX_BROWSERS) {
    const bin = findExecutable(name);
    if (bin) return { kind: 'chromium', cmd: bin };
  }
  return null;
}

function shellQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

function execQuote(value) {
  const text = String(value);
  return /\s/.test(text) ? '"' + text.replace(/"/g, '\\"') + '"' : text;
}

function launcherContent({ nodePath, scriptPath }) {
  return [
    '#!/usr/bin/env bash',
    '# JARVIS Desktop launcher (erzeugt von scripts/desktop-install.js)',
    'exec ' + shellQuote(nodePath) + ' ' + shellQuote(scriptPath) + ' --launch',
    ''
  ].join('\n');
}

function desktopEntry({ launcherPath, iconPath, name }) {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    'Name=' + (name || APP_NAME),
    'Comment=Lokaler KI-Assistent',
    'Exec=' + execQuote(launcherPath),
    'Icon=' + iconPath,
    'Terminal=false',
    'Categories=Utility;Office;',
    'StartupNotify=true',
    ''
  ].join('\n');
}

function installEntries() {
  const home = os.homedir();
  const binDir = path.join(home, '.local', 'bin');
  const appsDir = path.join(home, '.local', 'share', 'applications');
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(appsDir, { recursive: true });
  const scriptPath = path.join(ROOT, 'scripts', 'desktop-install.js');
  const launcherPath = path.join(binDir, 'jarvis-desktop');
  fs.writeFileSync(launcherPath, launcherContent({ nodePath: process.execPath, scriptPath }), { encoding: 'utf8', mode: 0o755 });
  try { fs.chmodSync(launcherPath, 0o755); } catch { /* Windows */ }
  const iconPath = path.join(ROOT, 'public', 'favicon.svg');
  const entry = desktopEntry({ launcherPath, iconPath });
  const entryPath = path.join(appsDir, 'jarvis.desktop');
  fs.writeFileSync(entryPath, entry, 'utf8');
  let shortcutPath = null;
  for (const desktopName of ['Desktop', 'Schreibtisch']) {
    const desktopDir = path.join(home, desktopName);
    try {
      if (!fs.statSync(desktopDir).isDirectory()) continue;
      shortcutPath = path.join(desktopDir, 'jarvis.desktop');
      fs.writeFileSync(shortcutPath, entry, { encoding: 'utf8', mode: 0o755 });
      try { fs.chmodSync(shortcutPath, 0o755); } catch { /* ignorieren */ }
      break;
    } catch { /* weiter */ }
  }
  return { launcherPath, entryPath, shortcutPath, iconPath };
}

async function serverIsUp(base) {
  try {
    const res = await fetch(base + '/api/health', { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

function openAppWindow(url) {
  const browser = findBrowser();
  if (browser && browser.kind === 'chromium') {
    const child = spawn(browser.cmd, ['--app=' + url, '--class=JARVIS', '--name=JARVIS'], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true, how: 'app-window', browser: browser.cmd };
  }
  if (browser && browser.kind === 'mac-app') {
    const child = spawn('open', ['-na', browser.cmd, '--args', '--app=' + url], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true, how: 'app-window', browser: browser.cmd };
  }
  if (process.platform === 'linux') {
    const xdg = findExecutable('xdg-open');
    if (xdg) {
      const child = spawn(xdg, [url], { detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true, how: 'browser-tab' };
    }
  }
  if (process.platform === 'darwin') {
    const open = findExecutable('open');
    if (open) {
      const child = spawn(open, [url], { detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true, how: 'browser-tab' };
    }
  }
  return { ok: false, error: 'Kein Browser gefunden. Bitte Chromium, Chrome oder Edge installieren.' };
}

async function launch() {
  const cfg = loadConfig();
  const host = cfg.host === '0.0.0.0' || cfg.host === '::' ? '127.0.0.1' : cfg.host;
  const base = 'http://' + host + ':' + cfg.port;
  if (!(await serverIsUp(base))) {
    console.log('Starte JARVIS ...');
    const res = spawnSync('bash', [path.join(ROOT, 'jarvis.sh'), 'start'], { cwd: ROOT, encoding: 'utf8', timeout: 30000 });
    if (res.error || res.status !== 0) {
      const detail = res.error ? res.error.message : String(res.stderr || res.stdout || '').trim().split('\n').slice(-3).join(' | ');
      throw new Error('JARVIS konnte nicht gestartet werden: ' + (detail || 'unbekannter Fehler'));
    }
  }
  const opened = openAppWindow(base + '/');
  if (!opened.ok) throw new Error(opened.error);
  if (opened.how === 'app-window') console.log('JARVIS Desktop-App geöffnet: ' + base + '/');
  else console.log('JARVIS im Browser geöffnet: ' + base + '/ (kein Chromium-basierter Browser für ein App-Fenster gefunden)');
}

function usage() {
  console.log('JARVIS Desktop-App (App-Fenster über einen installierten Chromium-Browser)');
  console.log('');
  console.log('Aufruf:');
  console.log('  node scripts/desktop-install.js              Verknüpfung installieren und JARVIS öffnen');
  console.log('  node scripts/desktop-install.js --install    nur Verknüpfung installieren');
  console.log('  node scripts/desktop-install.js --launch     JARVIS starten und App-Fenster öffnen');
  console.log('  node scripts/desktop-install.js --help       diese Hilfe');
  console.log('');
  console.log('Installierte Dateien:');
  console.log('  ~/.local/bin/jarvis-desktop');
  console.log('  ~/.local/share/applications/jarvis.desktop');
  console.log('  ~/Desktop/jarvis.desktop (falls ein Desktop-Ordner existiert)');
  console.log('Es werden keine Drittanbieter-Pakete benötigt.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    usage();
    return;
  }
  if (process.platform === 'win32' || !['linux', 'darwin'].includes(process.platform)) {
    console.error('Die Desktop-App wird nur auf Linux und macOS unterstützt.');
    process.exitCode = 1;
    return;
  }
  const launchOnly = args.includes('--launch');
  const installOnly = args.includes('--install');
  if (!launchOnly) {
    if (process.platform === 'linux') {
      const info = installEntries();
      console.log('Desktop-Verknüpfung installiert:');
      console.log('  Launcher: ' + info.launcherPath);
      console.log('  Menü:     ' + info.entryPath);
      if (info.shortcutPath) console.log('  Desktop:  ' + info.shortcutPath);
      if (!installOnly) console.log('');
    } else {
      console.log('Hinweis: Menü- und Desktop-Verknüpfungen werden nur auf Linux installiert. Auf macOS öffnet der Befehl direkt das App-Fenster.');
      if (installOnly) return;
    }
  }
  if (!installOnly) await launch();
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fehler: ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  });
}

module.exports = {
  APP_NAME,
  LINUX_BROWSERS,
  launcherContent,
  desktopEntry,
  findExecutable,
  findBrowser,
  installEntries,
  openAppWindow,
  serverIsUp,
  launch,
  usage
};
