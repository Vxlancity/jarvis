'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const { ROOT, loadConfig, saveConfig } = require('./config');
const engine = require('./engine');
const { findModel } = require('./models');

let job = null;

function idleJob() {
  return { status: 'idle', model: null, percent: 0, line: '', error: null, activated: false };
}

function getJob() {
  return job ? { ...job } : idleJob();
}

function cleanLine(line) {
  return String(line || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
}

function applyOutput(current, text) {
  const lines = String(text || '').split(/\r?\n/).map(cleanLine).filter(Boolean);
  for (const line of lines) {
    const match = line.match(/(\d{1,3})\s*%/);
    if (match) current.percent = Math.max(0, Math.min(100, Number(match[1])));
    current.line = line;
  }
}

function startDownload(name, options = {}) {
  const modelName = String(name || '').trim();
  const model = findModel(modelName);
  if (!model) {
    const err = new Error('Unbekanntes Modell: ' + modelName);
    err.status = 400;
    throw err;
  }
  if (job && job.status === 'downloading') {
    const err = new Error('Es wird bereits ein Modell geladen: ' + job.model);
    err.status = 409;
    throw err;
  }
  const activate = options.activate !== false;
  const now = new Date().toISOString();
  if (engine.installedModels().some((m) => m.name === modelName)) {
    job = { model: modelName, status: 'done', percent: 100, line: 'Modell ist bereits installiert.', error: null, activated: false, alreadyInstalled: true, startedAt: now, updatedAt: now };
    return getJob();
  }
  job = { model: modelName, status: 'downloading', percent: 0, line: 'Download wird vorbereitet ...', error: null, activated: false, startedAt: now, updatedAt: now };
  const script = path.join(ROOT, 'scripts', 'engine-install.js');
  const child = spawn(process.execPath, [script, '--model', modelName], {
    cwd: ROOT,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
  const onData = (buf) => {
    if (!job || job.model !== modelName) return;
    applyOutput(job, buf.toString('utf8'));
    job.updatedAt = new Date().toISOString();
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', (err) => {
    if (!job || job.model !== modelName) return;
    job.status = 'error';
    job.error = err.message || 'Download konnte nicht gestartet werden.';
    job.updatedAt = new Date().toISOString();
  });
  child.on('close', async (code) => {
    if (!job || job.model !== modelName) return;
    job.updatedAt = new Date().toISOString();
    if (code !== 0) {
      job.status = 'error';
      job.error = job.line && job.line !== 'Download wird vorbereitet ...' ? job.line : 'Download fehlgeschlagen (Code ' + code + ').';
      return;
    }
    if (!engine.installedModels().some((m) => m.name === modelName)) {
      job.status = 'error';
      job.error = 'Modell wurde nach dem Download nicht gefunden.';
      return;
    }
    job.percent = 100;
    if (!activate) {
      job.status = 'done';
      job.line = 'Modell geladen.';
      return;
    }
    job.line = 'Modell geladen. Engine startet mit ' + modelName + ' ...';
    job.updatedAt = new Date().toISOString();
    try {
      const cfg = loadConfig();
      const saved = saveConfig({ ...cfg, model: modelName });
      const started = await engine.restart(saved);
      if (started && started.ok) {
        job.activated = true;
        job.status = 'done';
        job.line = 'Modell ' + modelName + ' ist aktiv.';
      } else {
        job.status = 'error';
        job.error = (started && started.error) || 'Engine konnte nicht gestartet werden.';
      }
    } catch (err) {
      job.status = 'error';
      job.error = err && err.message ? err.message : 'Aktivierung fehlgeschlagen.';
    }
    job.updatedAt = new Date().toISOString();
  });
  return getJob();
}

module.exports = { getJob, startDownload, applyOutput, cleanLine };
