#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const quiet = process.argv.includes('--quiet');
let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    const result = fn();
    if (result === false) throw new Error('Bedingung nicht erfuellt.');
    passed += 1;
    if (!quiet) console.log('  \x1b[38;5;48m✔\x1b[0m ' + name);
  } catch (err) {
    failed += 1;
    const msg = name + ': ' + (err && err.message ? err.message : String(err));
    failures.push(msg);
    console.log('  \x1b[38;5;203m✖\x1b[0m ' + msg);
  }
}

async function checkAsync(name, fn) {
  try {
    const result = await fn();
    if (result === false) throw new Error('Bedingung nicht erfuellt.');
    passed += 1;
    if (!quiet) console.log('  \x1b[38;5;48m✔\x1b[0m ' + name);
  } catch (err) {
    failed += 1;
    const msg = name + ': ' + (err && err.message ? err.message : String(err));
    failures.push(msg);
    console.log('  \x1b[38;5;203m✖\x1b[0m ' + msg);
  }
}

const JS_FILES = [
  'server.js', 'update.js', 'scripts/check.js', 'scripts/engine-install.js', 'scripts/desktop-install.js',
  'lib/actions.js', 'lib/agent.js', 'lib/config.js', 'lib/engine.js', 'lib/model-installer.js', 'lib/models.js', 'lib/reader.js', 'lib/system.js',
  'lib/update-screen.js', 'lib/updater.js', 'lib/views.js', 'lib/voice.js', 'public/app.js'
];

const REQUIRED_FILES = [
  'package.json', 'README.md', 'CHANGELOG.md', 'install.sh', 'jarvis.sh', 'start.sh',
  'public/base.css', 'public/style.css', 'public/favicon.svg'
];

function runNode(args, options = {}) {
  return spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: options.timeout || 30000, env: options.env || process.env });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function rawRequest(port, method, pathName, headers, body) {
  return new Promise((resolve, reject) => {
    const payload = body || '';
    const req = http.request({
      host: '127.0.0.1',
      port,
      method,
      path: pathName,
      headers: { ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers }
    }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function testReader() {
  const reader = require(path.join(ROOT, 'lib', 'reader.js'));
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-reader-'));
  try {
    fs.writeFileSync(path.join(sandbox, 'hello.txt'), 'hallo jarvis', 'utf8');
    fs.writeFileSync(path.join(sandbox, '.env'), 'SECRET=1', 'utf8');
    fs.mkdirSync(path.join(sandbox, '.ssh'));
    fs.writeFileSync(path.join(sandbox, '.ssh', 'id_rsa'), 'PRIVATE', 'utf8');
    fs.mkdirSync(path.join(sandbox, 'unterordner'));

    const listing = reader.listDir(sandbox, [sandbox]);
    const names = listing.items.map((i) => i.name);
    if (!names.includes('hello.txt') || !names.includes('unterordner')) throw new Error('Eintraege fehlen: ' + names.join(', '));
    if (names.includes('.env') || names.includes('.ssh')) throw new Error('Geschuetzte Eintraege werden angezeigt.');

    const file = reader.readFile(path.join(sandbox, 'hello.txt'), [sandbox]);
    if (file.content !== 'hallo jarvis') throw new Error('Dateiinhalt falsch.');

    let blocked = false;
    try { reader.readFile(path.join(sandbox, '.env'), [sandbox]); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('.env wurde nicht blockiert.');

    blocked = false;
    try { reader.readFile(path.join(sandbox, '.ssh', 'id_rsa'), [sandbox]); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('.ssh wurde nicht blockiert.');

    blocked = false;
    try { reader.readFile('/etc/passwd', [sandbox]); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('Pfad ausserhalb der erlaubten Ordner wurde nicht blockiert.');

    blocked = false;
    try { reader.readFile(path.join(sandbox, '..', 'irgendwas.txt'), [sandbox]); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('Pfad mit .. wurde nicht blockiert.');
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

async function testApprovalLastStep() {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-agent-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-agent-data-'));
  try {
    fs.writeFileSync(path.join(dataDir, 'config.json'), JSON.stringify({ model: 'mock:1b', readRoots: [sandbox] }), 'utf8');
    const script = [
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "const ROOT = " + JSON.stringify(ROOT) + ";",
      "const engine = require(path.join(ROOT, 'lib', 'engine.js'));",
      "let calls = 0;",
      "const sandbox = process.env.TEST_SANDBOX;",
      "engine.chat = async (cfg, messages) => {",
      "  calls += 1;",
      "  if (calls <= 4) return { role: 'assistant', content: '', tool_calls: [{ id: 'call_' + calls, type: 'function', function: { name: 'list_dir', arguments: JSON.stringify({ path: sandbox }) } }] };",
      "  if (calls === 5) return { role: 'assistant', content: '', tool_calls: [{ id: 'call_5', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: path.join(sandbox, 'letzte.txt'), content: 'ok' }) } }] };",
      "  return { role: 'assistant', content: 'Fertig nach Bestätigung.', tool_calls: [] };",
      "};",
      "const agent = require(path.join(ROOT, 'lib', 'agent.js'));",
      "(async () => {",
      "  const first = await agent.ask('Schreibe bitte', []);",
      "  if (!first.pendingId) throw new Error('Keine Bestaetigung angefordert');",
      "  const target = path.join(sandbox, 'letzte.txt');",
      "  if (fs.existsSync(target)) throw new Error('Datei vor Bestaetigung geschrieben');",
      "  const done = await agent.approve(first.pendingId);",
      "  if (!/Fertig/.test(done.reply)) throw new Error('Antwort nach Bestaetigung falsch: ' + done.reply);",
      "  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== 'ok') throw new Error('Datei fehlt nach Bestaetigung');",
      "  if (calls !== 6) throw new Error('Engine-Aufrufe falsch: ' + calls);",
      "})().catch((err) => { console.error(err && err.message ? err.message : err); process.exit(1); });"
    ].join('\n');
    const res = runNode(['-e', script], { env: { ...process.env, JARVIS_DATA_DIR: dataDir, TEST_SANDBOX: sandbox } });
    if (res.status !== 0) throw new Error((res.stderr || res.stdout || 'Fehler').trim().split('\n').slice(-1)[0]);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

async function testActions() {
  const actions = require(path.join(ROOT, 'lib', 'actions.js'));
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-actions-'));
  try {
    const cfg = { readRoots: [sandbox] };
    const written = actions.writeFile({ path: path.join(sandbox, 'notiz.txt'), content: 'hallo jarvis' }, cfg);
    if (fs.readFileSync(written.path, 'utf8') !== 'hallo jarvis') throw new Error('Dateiinhalt falsch.');
    const nested = actions.writeFile({ path: path.join(sandbox, 'unterordner', 'neu.txt'), content: 'x' }, cfg);
    if (!fs.existsSync(nested.path)) throw new Error('Unterordner wurde nicht angelegt.');

    let blocked = false;
    try { actions.writeFile({ path: path.join(sandbox, '.env'), content: 'X=1' }, cfg); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('.env wurde nicht blockiert.');

    blocked = false;
    try { actions.writeFile({ path: path.join(sandbox, '..', 'ausserhalb.txt'), content: 'x' }, cfg); } catch (err) { blocked = err.status === 403; }
    if (!blocked) throw new Error('Pfad ausserhalb der erlaubten Ordner wurde nicht blockiert.');

    blocked = false;
    try { actions.validateCommand({ command: 'rm -rf /' }); } catch (err) { blocked = /gesperrt/i.test(err.message); }
    if (!blocked) throw new Error('Gefaehrlicher Befehl wurde nicht blockiert.');

    if (actions.isActionTool('read_file') || !actions.isActionTool('write_file') || !actions.isActionTool('run_command')) throw new Error('Aktionserkennung falsch.');
    const out = await actions.runCommand({ command: 'echo jarvis-test', timeoutSec: 10 });
    if (!out.ok || !out.stdout.includes('jarvis-test')) throw new Error('Befehl fehlgeschlagen: ' + (out.stderr || out.stdout || String(out.exitCode)));
    const desc = actions.describeAction('write_file', { path: '~/a.txt', content: 'abc' });
    if (!desc.title || !desc.preview.includes('abc')) throw new Error('describeAction falsch.');
    if (!actions.validateAction('run_command', { command: 'rm -rf /' }, cfg)) throw new Error('validateAction meldet keinen Fehler.');
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

async function httpSmoke() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-http-'));
  // Kein Modell setzen, damit der Test keine echte Engine startet (auch auf installierten Systemen).
  fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ model: '' }), 'utf8');
  const port = await freePort();
  const enginePort = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      JARVIS_DATA_DIR: tmp,
      JARVIS_HOST: '127.0.0.1',
      JARVIS_PORT: String(port),
      JARVIS_ENGINE_PORT: String(enginePort)
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });
  const base = 'http://127.0.0.1:' + port;
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      if (child.exitCode !== null) throw new Error('Server vorzeitig beendet: ' + log.slice(-300));
      try {
        const r = await fetch(base + '/api/health');
        if (r.ok) { ready = true; break; }
      } catch { /* noch nicht bereit */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!ready) throw new Error('Server nicht bereit: ' + log.slice(-300));

    const page = await fetch(base + '/');
    const html = await page.text();
    if (page.status !== 200 || !html.includes('JARVIS') || html.includes('__VERSION__')) throw new Error('Panel-Seite falsch.');
    if (!(await fetch(base + '/assets/app.js')).ok) throw new Error('app.js nicht erreichbar.');
    if (!(await fetch(base + '/assets/base.css')).ok) throw new Error('base.css nicht erreichbar.');
    if (!(await fetch(base + '/assets/style.css')).ok) throw new Error('style.css nicht erreichbar.');
    if (!(await fetch(base + '/favicon.svg')).ok) throw new Error('favicon.svg nicht erreichbar.');

    const health = await (await fetch(base + '/api/health')).json();
    if (!health.ok || health.name !== 'JARVIS' || health.mode !== 'actions') throw new Error('health-Antwort falsch.');

    const status = await (await fetch(base + '/api/status')).json();
    if (status.engineOnline !== false) throw new Error('/api/status engineOnline falsch.');
    if (typeof status.engineError !== 'string' || !status.engineError) throw new Error('/api/status engineError fehlt.');
    if (!Array.isArray(status.models)) throw new Error('/api/status models fehlt.');
    if (status.mode !== 'actions') throw new Error('/api/status mode falsch.');
    if (!Array.isArray(status.catalog) || status.catalog.length !== 4) throw new Error('/api/status catalog fehlt.');
    if (!status.modelDownload || typeof status.modelDownload.status !== 'string') throw new Error('/api/status modelDownload fehlt.');
    if (!html.includes('voice-toggle') || !html.includes('mic-btn') || !html.includes('model-catalog')) throw new Error('Neue Panel-Elemente fehlen.');

    const sys = await (await fetch(base + '/api/system')).json();
    if (!sys.engine || typeof sys.engine.online !== 'boolean') throw new Error('/api/system Engine-Feld fehlt.');

    const files = await fetch(base + '/api/files?path=~');
    if (files.status !== 200) throw new Error('/api/files Status ' + files.status);

    const blocked = await fetch(base + '/api/file?path=' + encodeURIComponent('/etc/passwd'));
    if (blocked.status !== 403) throw new Error('/api/file blockiert /etc/passwd nicht (' + blocked.status + ').');

    const chat = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: '' }) });
    if (chat.status !== 400) throw new Error('/api/chat leer Status ' + chat.status);

    const badModel = await fetch(base + '/api/model', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gibt-es-nicht' }) });
    if (badModel.status !== 400) throw new Error('/api/model unbekanntes Modell Status ' + badModel.status);

    const badDownload = await fetch(base + '/api/model', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gibt-es-nicht', download: true }) });
    if (badDownload.status !== 400) throw new Error('/api/model Download unbekanntes Modell Status ' + badDownload.status);

    const approveMissing = await fetch(base + '/api/actions/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'gibt-es-nicht' }) });
    if (approveMissing.status !== 404) throw new Error('/api/actions/approve unbekannte Aktion Status ' + approveMissing.status);

    const voice = await fetch(base + '/api/voice');
    const voiceInfo = await voice.json();
    if (voice.status !== 200 || typeof voiceInfo.serverTts !== 'boolean') throw new Error('/api/voice Antwort falsch.');
    const voiceBad = await fetch(base + '/api/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '' }) });
    if (voiceBad.status !== 400) throw new Error('/api/voice/speak leerer Text Status ' + voiceBad.status);

    const missing = await fetch(base + '/gibt-es-nicht');
    if (missing.status !== 404) throw new Error('404-Seite Status ' + missing.status);

    const upd = await (await fetch(base + '/api/update/status')).json();
    if (!upd || typeof upd.status !== 'string') throw new Error('Update-Status fehlt.');

    const evilHost = await rawRequest(port, 'GET', '/api/status', { Host: 'evil.example' });
    if (evilHost !== 403) throw new Error('Fremder Host nicht abgelehnt (' + evilHost + ').');
    const evilOrigin = await rawRequest(port, 'POST', '/api/update/request', { Origin: 'http://evil.example' });
    if (evilOrigin !== 403) throw new Error('Fremde Origin nicht abgelehnt (' + evilOrigin + ').');
    const crossSite = await rawRequest(port, 'POST', '/api/update/request', { 'Sec-Fetch-Site': 'cross-site' });
    if (crossSite !== 403) throw new Error('Cross-Site-Anfrage nicht abgelehnt (' + crossSite + ').');
    const sameOrigin = await rawRequest(port, 'POST', '/api/update/request', { Origin: base });
    if (sameOrigin !== 200) throw new Error('Gleiche Origin abgelehnt (' + sameOrigin + ').');

    const req = await fetch(base + '/api/update/request', { method: 'POST' });
    if (!req.ok) throw new Error('/api/update/request Status ' + req.status);
    const after = await (await fetch(base + '/api/update/status')).json();
    if (after.status !== 'requested') throw new Error('Update-Status nicht requested (' + after.status + ').');
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 200));
    try { child.kill('SIGKILL'); } catch { /* ignorieren */ }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignorieren */ }
  }
}

async function main() {
  if (!quiet) console.log('\nJARVIS Selbsttest\n');

  for (const rel of [...JS_FILES, ...REQUIRED_FILES]) {
    check('Datei vorhanden: ' + rel, () => fs.existsSync(path.join(ROOT, rel)));
  }

  for (const rel of JS_FILES) {
    check('Syntax OK: ' + rel, () => {
      const res = runNode(['--check', rel]);
      if (res.status !== 0) throw new Error((res.stderr || 'Syntaxfehler').trim().split('\n').slice(0, 2).join(' '));
      return true;
    });
  }

  check('Bash-Syntax OK: install.sh', () => {
    const res = spawnSync('bash', ['-n', path.join(ROOT, 'install.sh')], { encoding: 'utf8' });
    if (res.error) throw new Error(res.error.message);
    if (res.status !== 0) throw new Error((res.stderr || 'Syntaxfehler').trim());
    return true;
  });
  check('Bash-Syntax OK: jarvis.sh', () => {
    const res = spawnSync('bash', ['-n', path.join(ROOT, 'jarvis.sh')], { encoding: 'utf8' });
    if (res.error) throw new Error(res.error.message);
    if (res.status !== 0) throw new Error((res.stderr || 'Syntaxfehler').trim());
    return true;
  });

  check('Version ist Beta 0.2', () => {
    const pkg = require(path.join(ROOT, 'package.json'));
    if (!/^0\.2\.0-beta/.test(pkg.version)) throw new Error('Version: ' + pkg.version);
    if (pkg.dependencies && Object.keys(pkg.dependencies).length) throw new Error('Fremdpakete gefunden.');
    return true;
  });

  check('Konfiguration speichern und laden', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cfg-'));
    try {
      const script = [
        "const c = require(" + JSON.stringify(path.join(ROOT, 'lib', 'config.js')) + ");",
        "if (c.VERSION.indexOf('0.2.0-beta') !== 0) throw new Error('Version');",
        "const d = c.defaultConfig();",
        "if (d.enginePort !== 11435 || 'ollamaUrl' in d) throw new Error('Standard-Engine-Port');",
        "c.saveConfig({ host: '0.0.0.0', port: 3999, model: 'test:1b', enginePort: 11499, readRoots: [process.env.JARVIS_DATA_DIR] });",
        "const l = c.loadConfig();",
        "if (l.host !== '0.0.0.0' || l.port !== 3999 || l.model !== 'test:1b') throw new Error('Roundtrip');",
        "if (l.enginePort !== 11499) throw new Error('Engine-Port');",
        "if (!require('node:fs').existsSync(c.CONFIG_FILE)) throw new Error('Datei fehlt');"
      ].join('\n');
      const res = runNode(['-e', script], { env: { ...process.env, JARVIS_DATA_DIR: tmp } });
      if (res.status !== 0) throw new Error((res.stderr || 'Fehler').trim().split('\n').slice(-1)[0]);
      return true;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  check('Update-Status speichern und lesen', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-upd-'));
    try {
      const script = [
        "const u = require(" + JSON.stringify(path.join(ROOT, 'lib', 'updater.js')) + ");",
        "u.writeState({ status: 'requested', requestedAt: '2026-01-01T00:00:00.000Z' });",
        "const s = u.readState();",
        "if (s.status !== 'requested') throw new Error('Status falsch');",
        "u.writeState({ status: 'done' });",
        "if (u.readState().status !== 'done') throw new Error('Status done fehlt');",
        "if (typeof u.checkForUpdates !== 'function' || typeof u.hasGit !== 'function') throw new Error('Funktionen fehlen');"
      ].join('\n');
      const res = runNode(['-e', script], { env: { ...process.env, JARVIS_DATA_DIR: tmp } });
      if (res.status !== 0) throw new Error((res.stderr || 'Fehler').trim().split('\n').slice(-1)[0]);
      return true;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  check('Reader: lesen und blockieren', testReader);

  check('Update-Screen: Funktionen vorhanden', () => {
    const ui = require(path.join(ROOT, 'lib', 'update-screen.js'));
    for (const fn of ['clear', 'banner', 'printUpdateScreen', 'waitForConfirm', 'spinnerTask', 'progressBar', 'successBox', 'errorBox', 'cancelledBox']) {
      if (typeof ui[fn] !== 'function') throw new Error('Fehlt: ' + fn);
    }
    if (ui.stripAnsi('\x1b[38;5;45mJARVIS\x1b[0m') !== 'JARVIS') throw new Error('stripAnsi falsch');
    return true;
  });

  check('Panel-HTML enthaelt Version und Assets', () => {
    const views = require(path.join(ROOT, 'lib', 'views.js'));
    const html = views.panelPage({ version: '9.9.9-test' });
    if (!html.includes('9.9.9-test') || html.includes('__VERSION__')) throw new Error('Version nicht eingesetzt');
    if (!html.includes('/assets/app.js') || !html.includes('/assets/base.css') || !html.includes('/assets/style.css')) throw new Error('Assets fehlen');
    if (!html.includes('engine-pill') || html.includes('ollama-pill') || /Ollama/i.test(html)) throw new Error('Engine-Anzeige fehlt oder Ollama-Referenz vorhanden');
    for (const id of ['voice-toggle', 'mic-btn', 'model-catalog']) {
      if (!html.includes(id)) throw new Error('Neues Element fehlt: ' + id);
    }
    if (/Read-Only|Nur Lesen/i.test(html)) throw new Error('Veralteter Read-Only-Hinweis im Panel');
    if (!/Aktionen mit Best/i.test(html)) throw new Error('Hinweis auf bestaetigte Aktionen fehlt');
    return true;
  });

  check('Panel-HTML zeigt Modell-Mindestanforderungen', () => {
    const views = require(path.join(ROOT, 'lib', 'views.js'));
    const html = views.panelPage({ version: '9.9.9-test' });
    if (!html.includes('Empfohlene Modelle')) throw new Error('Ueberschrift fehlt');
    for (const name of ['qwen2.5:1.5b', 'llama3.2:3b', 'qwen2.5:3b', 'mistral:7b']) {
      if (!html.includes(name)) throw new Error('Modell fehlt: ' + name);
    }
    if (!html.includes('mind. 4 GB RAM') || !html.includes('mind. 8 GB RAM')) throw new Error('Mindestanforderungen fehlen');
    return true;
  });

  check('Modelle: empfohlene Mindestanforderungen und GGUF-Quelle', () => {
    const models = require(path.join(ROOT, 'lib', 'models.js'));
    if (!Array.isArray(models.MODELS) || models.MODELS.length !== 4) throw new Error('Modellliste unvollstaendig');
    for (const m of models.MODELS) {
      if (!m.name || !(m.minRamGb > 0) || !(m.minDiskGb > 0) || !(m.downloadGb > 0)) throw new Error('Werte fehlen: ' + m.name);
      if (!m.file || !/\.gguf$/i.test(m.file)) throw new Error('GGUF-Datei fehlt: ' + m.name);
      if (!m.url || !/^https:\/\//.test(m.url)) throw new Error('Download-Quelle fehlt: ' + m.name);
    }
    const recommended = models.MODELS.filter((m) => m.recommended).map((m) => m.name);
    if (recommended.join(',') !== 'qwen2.5:1.5b') throw new Error('Empfehlung falsch: ' + recommended.join(','));
    if (!models.findModel('llama3.2:3b') || models.findModel('gibt-es-nicht')) throw new Error('findModel falsch');
    return true;
  });

  check('Engine: Pfade und Fehlermeldungen', () => {
    const engine = require(path.join(ROOT, 'lib', 'engine.js'));
    for (const fn of ['start', 'stop', 'restart', 'status', 'chat', 'friendlyError', 'libraryHint', 'catalog', 'installedModels', 'modelPath', 'binaryPath', 'baseUrl']) {
      if (typeof engine[fn] !== 'function') throw new Error('Fehlt: ' + fn);
    }
    const hint = engine.libraryHint('/home/x/vendor/llama/llama-server: error while loading shared libraries: libgomp.so.1: cannot open shared object file');
    if (!hint || !/libgomp1/.test(hint)) throw new Error('libraryHint fuer libgomp falsch');
    if (engine.libraryHint('normale Ausgabe ohne Fehler') !== null) throw new Error('libraryHint ohne Fehler falsch');
    const cat = engine.catalog('qwen2.5:1.5b');
    if (!Array.isArray(cat) || cat.length !== 4 || !cat.some((m) => m.name === 'qwen2.5:1.5b' && m.active === true)) throw new Error('catalog falsch');
    if (engine.baseUrl({ enginePort: 12345 }) !== 'http://127.0.0.1:12345') throw new Error('baseUrl falsch');
    if (engine.baseUrl({}) !== 'http://127.0.0.1:11435') throw new Error('Standard-Port falsch');
    const mp = engine.modelPath('qwen2.5:1.5b');
    if (!mp || !mp.endsWith('qwen2.5-1.5b-instruct-q4_k_m.gguf')) throw new Error('Modellpfad falsch');
    if (!/Engine/i.test(engine.friendlyError({ code: 'ECONNREFUSED' }))) throw new Error('Fehlermeldung falsch');
    if (!/Zeit/i.test(engine.friendlyError({ name: 'TimeoutError' }))) throw new Error('Timeout-Meldung falsch');
    if (!/Engine/i.test(engine.friendlyError({ status: 404 }))) throw new Error('404-Meldung falsch');
    if (!Array.isArray(engine.installedModels())) throw new Error('installedModels falsch');
    return true;
  });

  check('Engine-Installationsskript: Hilfe ohne Netzwerk', () => {
    const res = runNode(['scripts/engine-install.js']);
    const out = ((res.stdout || '') + (res.stderr || ''));
    if (res.status === 0) throw new Error('Exit-Code 0 ohne Aufgabe');
    if (!out.includes('--engine') || !out.includes('--model')) throw new Error('Hilfe unvollstaendig');
    return true;
  });

  check('Agent: Werkzeuge mit Bestaetigung', () => {
    const agent = require(path.join(ROOT, 'lib', 'agent.js'));
    const actions = require(path.join(ROOT, 'lib', 'actions.js'));
    const names = agent.TOOLS.map((t) => t.function && t.function.name);
    for (const name of ['system_info', 'list_dir', 'read_file', 'write_file', 'run_command']) {
      if (!names.includes(name)) throw new Error('Werkzeug fehlt: ' + name);
    }
    if (!/Best(ae|ä)tigung/i.test(agent.SYSTEM_PROMPT)) throw new Error('Bestaetigung fehlt im Prompt');
    if (typeof agent.approve !== 'function' || typeof agent.reject !== 'function') throw new Error('Bestaetigungs-Funktionen fehlen');
    if (!actions.isActionTool('write_file') || !actions.isActionTool('run_command') || actions.isActionTool('read_file')) throw new Error('Aktionserkennung falsch');
    return true;
  });

  check('Voice: Status meldet lokale Sprachausgabe', () => {
    const voice = require(path.join(ROOT, 'lib', 'voice.js'));
    const st = voice.status();
    if (!st || typeof st.serverTts !== 'boolean' || !('serverEngine' in st)) throw new Error('Statusfelder fehlen');
    return true;
  });

  check('Model-Installer: lehnt unbekanntes Modell ab', () => {
    const script = [
      "const m = require(" + JSON.stringify(path.join(ROOT, 'lib', 'model-installer.js')) + ");",
      "if (m.getJob().status !== 'idle') throw new Error('Startstatus');",
      "let blocked = false; try { m.startDownload('gibt-es-nicht'); } catch (err) { blocked = err.status === 400; }",
      "if (!blocked) throw new Error('Unbekanntes Modell nicht abgelehnt');",
      "if (m.getJob().status !== 'idle') throw new Error('Job nach Fehler');"
    ].join('\n');
    const res = runNode(['-e', script]);
    if (res.status !== 0) throw new Error((res.stderr || 'Fehler').trim().split('\n').slice(-1)[0]);
    return true;
  });

  check('Desktop-App: Eintrag und Launcher', () => {
    const desktop = require(path.join(ROOT, 'scripts', 'desktop-install.js'));
    const entry = desktop.desktopEntry({ launcherPath: '/home/test/.local/bin/jarvis-desktop', iconPath: '/home/test/jarvis/public/favicon.svg' });
    if (!entry.includes('[Desktop Entry]') || !entry.includes('Exec=/home/test/.local/bin/jarvis-desktop') || !entry.includes('Icon=/home/test/jarvis/public/favicon.svg')) throw new Error('Desktop-Eintrag unvollstaendig');
    const launcher = desktop.launcherContent({ nodePath: '/usr/bin/node', scriptPath: '/home/test/jarvis/scripts/desktop-install.js' });
    if (!launcher.startsWith('#!/usr/bin/env bash') || !launcher.includes('--launch')) throw new Error('Launcher unvollstaendig');
    const help = runNode(['scripts/desktop-install.js', '--help']);
    if (help.status !== 0 || !((help.stdout || '') + (help.stderr || '')).includes('desktop')) throw new Error('Hilfe fehlt');
    return true;
  });

  await checkAsync('Actions: schreiben, Befehle, Schutzregeln', testActions);
  await checkAsync('Agent: Bestaetigung auch in der letzten Runde', testApprovalLastStep);

  const httpTests = [
    ['Panel und API antworten', httpSmoke],
    ['Reader blockiert /etc/passwd', testReader]
  ];
  // HTTP-Smoke laeuft asynchron als abschliessender Block.
  const httpPromise = httpSmoke().then(
    () => { passed += 1; if (!quiet) console.log('  \x1b[38;5;48m✔\x1b[0m ' + httpTests[0][0]); },
    (err) => {
      failed += 1;
      const msg = httpTests[0][0] + ': ' + (err && err.message ? err.message : String(err));
      failures.push(msg);
      console.log('  \x1b[38;5;203m✖\x1b[0m ' + msg);
    }
  );
  await httpPromise;

  if (quiet) {
    if (failed) console.log(failures.join('\n'));
    else console.log('Selbsttest OK: ' + passed + ' Pruefungen bestanden.');
  } else {
    console.log('\n' + (failed ? 'Fehlgeschlagen: ' + failed + ' · Bestanden: ' + passed : 'Alle ' + passed + ' Pruefungen bestanden.'));
  }
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('Selbsttest abgebrochen:', err && err.message ? err.message : err);
  process.exit(1);
});
