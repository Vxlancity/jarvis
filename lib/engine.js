'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { ROOT, DEFAULT_ENGINE_PORT } = require('./config');
const { MODELS, findModel } = require('./models');

const MODELS_DIR = path.join(ROOT, 'models');
const VENDOR_DIR = path.join(ROOT, 'vendor', 'llama');
const LOG_DIR = path.join(ROOT, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'engine.log');
const LOOPBACK = '127.0.0.1';

let child = null;
let lastError = null;
let stopping = false;

function binaryPath() {
  return path.join(VENDOR_DIR, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
}

function portOf(cfg) {
  const port = Number(cfg && cfg.enginePort);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_ENGINE_PORT;
}

function baseUrl(cfg) {
  return 'http://' + LOOPBACK + ':' + portOf(cfg);
}

function modelPath(name) {
  const model = findModel(name);
  if (!model || !model.file) return null;
  return path.join(MODELS_DIR, model.file);
}

function installedModels() {
  if (!fs.existsSync(MODELS_DIR)) return [];
  const list = [];
  for (const m of MODELS) {
    const p = path.join(MODELS_DIR, m.file);
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.size > 0) {
        list.push({
          name: m.name,
          file: m.file,
          size: st.size,
          modified: st.mtime.toISOString(),
          recommended: !!m.recommended,
          minRamGb: m.minRamGb,
          minDiskGb: m.minDiskGb
        });
      }
    } catch { /* nicht installiert */ }
  }
  return list;
}

function appendLog(line) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, '[' + new Date().toISOString() + '] ' + line + '\n');
  } catch { /* ignorieren */ }
}

function libraryHint(logText) {
  const text = String(logText || '');
  const match = text.match(/error while loading shared libraries:\s*([^\s:]+)/);
  if (!match) return null;
  const lib = match[1];
  if (/^libgomp/i.test(lib)) {
    return 'Die lokale KI-Engine kann nicht starten: ' + lib + ' fehlt. Auf Debian/Ubuntu hilft: sudo apt install libgomp1. Details in logs/engine.log.';
  }
  return 'Die lokale KI-Engine kann nicht starten: ' + lib + ' fehlt. Bitte die Systembibliothek installieren. Details in logs/engine.log.';
}

function friendlyError(err) {
  if (!err) return 'Unbekannter Fehler.';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'Die lokale KI-Engine hat nicht rechtzeitig geantwortet. Das Modell ist vielleicht zu gross fuer dieses Geraet.';
  const code = err.code || (err.cause && err.cause.code);
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH' || code === 'ENOTFOUND' || code === 'ECONNRESET') {
    return 'Die lokale KI-Engine ist nicht erreichbar. In der Konsole neu starten: ./jarvis.sh restart (Log: logs/engine.log).';
  }
  if (err.status === 503) return 'Das Modell wird noch geladen. Bitte kurz warten.';
  if (err.status === 404) return 'Die lokale KI-Engine oder das Modell wurde nicht gefunden. In der Konsole pruefen: node scripts/engine-install.js --help';
  return err.message || 'Unbekannter Fehler.';
}

async function probeHealth(cfg, timeoutMs) {
  try {
    const res = await fetch(baseUrl(cfg) + '/health', { method: 'GET', signal: AbortSignal.timeout(timeoutMs || 600) });
    if (res.ok) return 'ready';
    if (res.status === 503) return 'loading';
    return 'offline';
  } catch {
    return 'offline';
  }
}

async function start(cfg) {
  if (!cfg || !cfg.model) {
    lastError = null;
    return { ok: true, started: false, loading: false };
  }
  if (child && child.exitCode === null) {
    return { ok: true, started: false, loading: true, alreadyRunning: true, pid: child.pid };
  }
  const bin = binaryPath();
  const modelFile = modelPath(cfg.model);
  if (!fs.existsSync(bin)) {
    lastError = 'Die lokale KI-Engine (llama.cpp) ist nicht installiert. In der Konsole laden: node scripts/engine-install.js --engine';
    return { ok: false, error: lastError, loading: false };
  }
  if (!modelFile || !fs.existsSync(modelFile)) {
    lastError = 'Das Modell ' + cfg.model + ' ist nicht installiert. In der Konsole laden: node scripts/engine-install.js --model ' + cfg.model;
    return { ok: false, error: lastError, loading: false };
  }
  try { fs.mkdirSync(LOG_DIR, { recursive: true }); } catch { /* ignorieren */ }
  const args = [
    '--model', modelFile,
    '--host', LOOPBACK,
    '--port', String(portOf(cfg)),
    '--ctx-size', '4096',
    '--parallel', '1',
    '--jinja',
    '--alias', cfg.model
  ];
  const env = { ...process.env };
  const libKey = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
  env[libKey] = VENDOR_DIR + (env[libKey] ? path.delimiter + env[libKey] : '');
  let logFd = null;
  try { logFd = fs.openSync(LOG_FILE, 'a'); } catch { /* ignorieren */ }
  stopping = false;
  lastError = null;
  appendLog('Start: ' + bin + ' ' + args.join(' '));
  let proc;
  try {
    proc = spawn(bin, args, {
      cwd: VENDOR_DIR,
      env,
      stdio: ['ignore', logFd === null ? 'ignore' : logFd, logFd === null ? 'ignore' : logFd]
    });
  } catch (err) {
    if (logFd !== null) { try { fs.closeSync(logFd); } catch { /* ignorieren */ } }
    lastError = 'Die lokale KI-Engine konnte nicht gestartet werden: ' + (err.message || 'Unbekannter Fehler');
    return { ok: false, error: lastError, loading: false };
  }
  if (logFd !== null) { try { fs.closeSync(logFd); } catch { /* ignorieren */ } }
  child = proc;
  proc.on('error', (err) => {
    if (child === proc) child = null;
    lastError = 'Die lokale KI-Engine konnte nicht gestartet werden: ' + (err.message || 'Unbekannter Fehler');
    appendLog('Fehler: ' + lastError);
  });
    proc.on('exit', (code, signal) => {
    if (child === proc) child = null;
    const wasStopping = stopping;
    stopping = false;
    if (!wasStopping) {
      let hint = null;
      if (code !== 0 || signal) {
        try {
          const log = fs.readFileSync(LOG_FILE, 'utf8');
          const startIdx = log.lastIndexOf('Start: ');
          hint = libraryHint(startIdx >= 0 ? log.slice(startIdx) : log.slice(-4000));
        } catch { /* Log ist optional */ }
      }
      lastError = hint || ('Die lokale KI-Engine wurde beendet (' + (signal || ('Code ' + code)) + '). Details in logs/engine.log.');
      appendLog('Ende: ' + lastError);
    } else {
      appendLog('Gestoppt.');
    }
  });
  return { ok: true, started: true, loading: true, pid: proc.pid };
}

function stop() {
  return new Promise((resolve) => {
    const proc = child;
    if (!proc || proc.exitCode !== null) {
      child = null;
      resolve();
      return;
    }
    stopping = true;
    let done = false;
    let timer = null;
    let hard = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      if (hard) clearTimeout(hard);
      resolve();
    };
    proc.once('exit', finish);
    try { proc.kill('SIGTERM'); } catch { finish(); return; }
    timer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignorieren */ } }, 1200);
    hard = setTimeout(finish, 2000);
  });
}

async function restart(cfg) {
  await stop();
  await new Promise((r) => setTimeout(r, 250));
  return start(cfg);
}

function catalog(activeModel) {
  const installed = new Set(installedModels().map((m) => m.name));
  return MODELS.map((m) => ({
    name: m.name,
    file: m.file,
    downloadGb: m.downloadGb,
    minRamGb: m.minRamGb,
    minDiskGb: m.minDiskGb,
    recommended: !!m.recommended,
    installed: installed.has(m.name),
    active: m.name === activeModel
  }));
}

async function status(cfg) {
  const models = installedModels();
  const health = await probeHealth(cfg, 600);
  const alive = !!(child && child.exitCode === null);
  const base = {
    models,
    binary: fs.existsSync(binaryPath()),
    enginePort: portOf(cfg),
    model: cfg && cfg.model ? cfg.model : ''
  };
  if (health === 'ready') {
    lastError = null;
    return { online: true, loading: false, error: null, ...base };
  }
  if (health === 'loading' || alive) {
    return { online: false, loading: true, error: null, ...base };
  }
  let error = lastError;
  if (!error) {
    if (!base.binary) error = 'Die lokale KI-Engine (llama.cpp) ist nicht installiert. In der Konsole laden: node scripts/engine-install.js --engine';
    else if (!base.model) error = 'Kein Modell eingestellt. Bitte im Installer oder Panel ein Modell waehlen.';
    else if (!modelPath(base.model) || !fs.existsSync(modelPath(base.model))) error = 'Das Modell ' + base.model + ' ist nicht installiert. In der Konsole laden: node scripts/engine-install.js --model ' + base.model;
    else error = 'Die lokale KI-Engine laeuft nicht. In der Konsole neu starten: ./jarvis.sh restart';
  }
  return { online: false, loading: false, error, ...base };
}

async function request(url, options, timeoutMs) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* null lassen */ }
  if (!res.ok) {
    const raw = (data && ((data.error && (data.error.message || data.error)) || data.message)) || ('HTTP ' + res.status);
    const msg = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const err = new Error(String(msg).slice(0, 300) || ('HTTP ' + res.status));
    err.status = res.status;
    throw err;
  }
  return data;
}

async function chat(cfg, messages, opts = {}) {
  const body = {
    model: cfg.model,
    messages,
    stream: false,
    temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.3
  };
  if (Array.isArray(opts.tools) && opts.tools.length) {
    body.tools = opts.tools;
    body.tool_choice = 'auto';
  }
  const data = await request(baseUrl(cfg) + '/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }, opts.timeoutMs || 180000);
  const msg = data && Array.isArray(data.choices) && data.choices[0] && data.choices[0].message;
  if (!msg) throw new Error('Ungueltige Antwort der lokalen KI-Engine.');
  return {
    role: 'assistant',
    content: typeof msg.content === 'string' ? msg.content : '',
    tool_calls: Array.isArray(msg.tool_calls) ? msg.tool_calls : []
  };
}

process.on('exit', () => {
  if (child && child.exitCode === null) {
    try { child.kill('SIGKILL'); } catch { /* ignorieren */ }
  }
});

module.exports = {
start, stop, restart, status, chat, friendlyError, libraryHint, catalog, installedModels, modelPath, binaryPath, baseUrl,
  MODELS_DIR, VENDOR_DIR, LOG_FILE
};
