'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const MAX_TEXT = 2000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const ENGINES = [
  { name: 'espeak-ng', args: ['-v', 'de', '-s', '160', '--stdout', '--stdin'] },
  { name: 'espeak', args: ['-v', 'de', '-s', '160', '--stdout', '--stdin'] }
];

function findExecutable(name) {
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

function findEngine() {
  for (const engine of ENGINES) {
    const bin = findExecutable(engine.name);
    if (bin) return { ...engine, bin };
  }
  return null;
}

function status() {
  const engine = findEngine();
  return {
    serverEngine: engine ? engine.name : null,
    serverTts: !!engine,
    maxText: MAX_TEXT,
    browserTts: true
  };
}

function synthesize(text) {
  const clean = String(text == null ? '' : text).trim();
  if (!clean) {
    const err = new Error('Text fehlt.');
    err.status = 400;
    return Promise.reject(err);
  }
  if (clean.length > MAX_TEXT) {
    const err = new Error('Text ist zu lang (maximal ' + MAX_TEXT + ' Zeichen).');
    err.status = 400;
    return Promise.reject(err);
  }
  const engine = findEngine();
  if (!engine) {
    const err = new Error('Keine lokale Sprachausgabe gefunden (espeak-ng fehlt). Der Browser spricht selbst, wenn er eine Stimme hat.');
    err.status = 501;
    return Promise.reject(err);
  }
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn(value);
    };
    const child = spawn(engine.bin, engine.args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const chunks = [];
    let size = 0;
    let errText = '';
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignorieren */ }
      finish(reject, Object.assign(new Error('Sprachausgabe hat zu lange gedauert.'), { status: 504 }));
    }, 20000);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_AUDIO_BYTES) {
        try { child.kill('SIGKILL'); } catch { /* ignorieren */ }
        finish(reject, Object.assign(new Error('Sprachausgabe ist zu gross.'), { status: 500 }));
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => { errText += chunk.toString('utf8'); });
    child.on('error', (err) => {
      finish(reject, Object.assign(new Error('Sprachausgabe konnte nicht gestartet werden: ' + err.message), { status: 500 }));
    });
    child.on('close', (code) => {
      if (code !== 0) {
        const detail = errText.trim().split('\n').filter(Boolean).slice(-1)[0] || ('Code ' + code);
        finish(reject, Object.assign(new Error('Sprachausgabe fehlgeschlagen: ' + detail.slice(0, 200)), { status: 500 }));
        return;
      }
      if (!chunks.length) {
        finish(reject, Object.assign(new Error('Sprachausgabe lieferte keine Audiodaten.'), { status: 500 }));
        return;
      }
      finish(resolve, Buffer.concat(chunks));
    });
    child.stdin.on('error', () => { /* Kindprozess kann frueh schliessen */ });
    child.stdin.end(clean, 'utf8');
  });
}

module.exports = { MAX_TEXT, findExecutable, findEngine, status, synthesize };
