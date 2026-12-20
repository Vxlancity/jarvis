#!/usr/bin/env node
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { ROOT, VERSION, MODE, loadConfig, saveConfig } = require('./lib/config');
const { findModel } = require('./lib/models');
const system = require('./lib/system');
const reader = require('./lib/reader');
const engine = require('./lib/engine');
const agent = require('./lib/agent');
const actions = require('./lib/actions');
const voice = require('./lib/voice');
const modelInstaller = require('./lib/model-installer');
const updater = require('./lib/updater');
const views = require('./lib/views');

const PUBLIC_DIR = path.join(ROOT, 'public');
const STARTED_AT = Date.now();
const MAX_BODY = 256 * 1024;
const STATIC_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(html) });
  res.end(html);
}

function sendText(res, status, text) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > MAX_BODY) {
        failed = true;
        const err = new Error('Anfrage ist zu gross.');
        err.status = 413;
        reject(err);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        const err = new Error('Ungueltiges JSON.');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', (err) => { if (!failed) { failed = true; reject(err); } });
  });
}

function serveStatic(res, relPath) {
  const file = path.resolve(PUBLIC_DIR, relPath);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return sendText(res, 403, 'Verboten');
  let stat;
  try { stat = fs.statSync(file); } catch { return sendText(res, 404, 'Nicht gefunden'); }
  if (!stat.isFile()) return sendText(res, 404, 'Nicht gefunden');
  const type = STATIC_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache', 'Content-Length': stat.size });
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

function hostnameOfHostHeader(hostHeader) {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    return end > 0 ? raw.slice(0, end + 1) : raw;
  }
  return raw.split(':')[0];
}

function hostAllowed(hostHeader, cfg) {
  const host = hostnameOfHostHeader(hostHeader);
  if (!host) return false;
  if (['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)) return true;
  const sys = String(os.hostname() || '').toLowerCase();
  if (sys && (host === sys || host === sys + '.local')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  if (/^\[[0-9a-f:.]+\]$/.test(host)) return true;
  const configured = String((cfg && cfg.host) || '').trim().toLowerCase();
  if (configured && configured !== '0.0.0.0' && configured !== '::' && host === configured) return true;
  return false;
}

function requestGuard(req, cfg) {
  if (!hostAllowed(req.headers.host, cfg)) return 'Ungueltiger Host.';
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return null;
  const host = String(req.headers.host || '').toLowerCase();
  const origin = req.headers.origin;
  if (origin) {
    let originHost = '';
    try { originHost = new URL(String(origin)).host.toLowerCase(); } catch { return 'Ungueltige Origin.'; }
    if (originHost !== host) return 'Ungueltige Origin.';
  }
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') return 'Cross-Site-Anfrage abgelehnt.';
  return null;
}

async function handleApi(req, res, url) {
  const route = url.pathname.replace(/^\/api/, '') || '/';
  const method = req.method || 'GET';
  const cfg = loadConfig();

  const guardError = requestGuard(req, cfg);
  if (guardError) return sendJson(res, 403, { error: guardError });

  if (route === '/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, name: 'JARVIS', version: VERSION, mode: MODE });
  }

  if (route === '/status' && method === 'GET') {
    const eng = await engine.status(cfg);
    return sendJson(res, 200, {
      name: 'JARVIS',
      version: VERSION,
      mode: MODE,
      beta: true,
      model: cfg.model,
      models: eng.models,
      catalog: engine.catalog(cfg.model),
      modelDownload: modelInstaller.getJob(),
      engineOnline: eng.online,
      engineLoading: eng.loading,
      engineError: eng.error || null,
      commit: updater.currentCommit(),
      git: updater.hasGit(),
      uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
      startedAt: new Date(STARTED_AT).toISOString(),
      update: updater.readState(),
      panelHost: cfg.host,
      panelPort: cfg.port,
      readRoots: cfg.readRoots.map(reader.pretty)
    });
  }

  if (route === '/system' && method === 'GET') {
    const info = await system.getSystemInfo();
    const eng = await engine.status(cfg);
    return sendJson(res, 200, { ...info, engine: { online: eng.online, loading: eng.loading, modelCount: eng.models.length } });
  }

  if (route === '/files' && method === 'GET') {
    try {
      return sendJson(res, 200, reader.listDir(url.searchParams.get('path') || '~', cfg.readRoots));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message });
    }
  }

  if (route === '/file' && method === 'GET') {
    try {
      return sendJson(res, 200, reader.readFile(url.searchParams.get('path') || '', cfg.readRoots));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message });
    }
  }

  if (route === '/models' && method === 'GET') {
    return sendJson(res, 200, await engine.status(cfg));
  }

  if (route === '/model' && method === 'POST') {
    const body = await readBody(req);
    const model = String(body.model || '').trim();
    if (!model) return sendJson(res, 400, { error: 'Modellname fehlt.' });
    if (model.length > 100 || /[\r\n]/.test(model)) return sendJson(res, 400, { error: 'Ungueltiger Modellname.' });
    if (!findModel(model)) return sendJson(res, 400, { error: 'Unbekanntes Modell. Bitte eines der empfohlenen Modelle waehlen.' });
    if (!engine.installedModels().some((m) => m.name === model)) {
      if (body.download) {
        try {
          const job = modelInstaller.startDownload(model, { activate: true });
          return sendJson(res, 202, { ok: true, downloading: job.status === 'downloading', model, download: job });
        } catch (err) {
          return sendJson(res, err.status || 500, { error: err.message || 'Download konnte nicht gestartet werden.' });
        }
      }
      return sendJson(res, 400, {
        error: 'Modell ' + model + ' ist nicht installiert. Im Panel laden oder in der Konsole: node scripts/engine-install.js --model ' + model,
        canDownload: true
      });
    }
    const saved = saveConfig({ ...cfg, model });
    const started = await engine.restart(saved).catch((err) => ({ ok: false, error: err && err.message ? err.message : 'Engine konnte nicht gestartet werden.' }));
    return sendJson(res, 200, { ok: true, model: saved.model, engineStarted: !!(started && started.ok), engineError: started && !started.ok ? (started.error || null) : null });
  }

  if (route === '/chat' && method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, await agent.ask(body.message, body.history));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Chat fehlgeschlagen.' });
    }
  }

  if (route === '/actions/approve' && method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, await agent.approve(body.id));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Aktion fehlgeschlagen.' });
    }
  }

  if (route === '/actions/reject' && method === 'POST') {
    const body = await readBody(req);
    try {
      return sendJson(res, 200, await agent.reject(body.id));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Aktion fehlgeschlagen.' });
    }
  }

  if (route === '/voice' && method === 'GET') {
    return sendJson(res, 200, voice.status());
  }

  if (route === '/voice/speak' && method === 'POST') {
    const body = await readBody(req);
    try {
      const audio = await voice.synthesize(body.text);
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'Content-Length': audio.length });
      return res.end(audio);
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Sprachausgabe fehlgeschlagen.' });
    }
  }

  if (route === '/update/check' && method === 'POST') {
    try {
      return sendJson(res, 200, updater.checkForUpdates({ fetch: true }));
    } catch (err) {
      return sendJson(res, 200, { ok: false, message: updater.cleanGitError(err) });
    }
  }

  if (route === '/update/request' && method === 'POST') {
    if (!updater.hasGit()) return sendJson(res, 400, { error: 'Updates sind nur bei einer Git-Installation moeglich.' });
    return sendJson(res, 200, { ok: true, state: updater.requestUpdate() });
  }

  if (route === '/update/status' && method === 'GET') {
    return sendJson(res, 200, updater.readState());
  }

  return sendJson(res, 404, { error: 'Unbekannte API-Route.' });
}

const server = http.createServer(async (req, res) => {
  try {
    let url;
    try { url = new URL(req.url || '/', 'http://localhost'); } catch { return sendText(res, 400, 'Ungueltige Anfrage'); }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendText(res, 405, 'Methode nicht erlaubt');
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      return sendHtml(res, 200, views.panelPage({ version: VERSION }));
    }
    if (url.pathname === '/favicon.svg') {
      return serveStatic(res, 'favicon.svg');
    }
    if (url.pathname.startsWith('/assets/')) {
      return serveStatic(res, url.pathname.slice('/assets/'.length));
    }
    return sendHtml(res, 404, views.errorPage(404, 'Seite nicht gefunden.'));
  } catch (err) {
    console.error('[server] Fehler:', err && err.message ? err.message : err);
    if (!res.headersSent) {
      const status = err && Number.isInteger(err.status) ? err.status : 500;
      const message = status === 500 ? 'Interner Serverfehler.' : (err.message || 'Ungueltige Anfrage.');
      sendJson(res, status, { error: message });
    } else {
      res.end();
    }
  }
});

const cfg = loadConfig();
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error('[server] Port ' + cfg.port + ' ist belegt. Bitte in data/config.json einen anderen Port setzen.');
  else console.error('[server] Startfehler:', err.message);
  process.exit(1);
});

server.listen(cfg.port, cfg.host, () => {
  const shownHost = cfg.host === '0.0.0.0' || cfg.host === '::' ? '127.0.0.1' : cfg.host;
  console.log('JARVIS ' + VERSION + ' laeuft auf http://' + shownHost + ':' + cfg.port + ' (Bind: ' + cfg.host + ', Modus: ' + MODE + ')');
  engine.start(cfg).then((r) => {
    if (r && r.ok && r.started) console.log('[engine] Lokale KI-Engine startet (Modell ' + cfg.model + ').');
    else if (r && r.ok) console.log('[engine] Kein aktives Modell.');
    else if (r && r.error) console.log('[engine] ' + r.error);
  }).catch((err) => console.error('[engine] Startfehler:', err && err.message ? err.message : err));
});

function shutdown() {
  engine.stop().catch(() => { /* ignorieren */ });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

let lastAnnounced = null;
setInterval(() => {
  try {
    const st = updater.readState();
    if (st.status === 'requested' && st.requestedAt && st.requestedAt !== lastAnnounced) {
      lastAnnounced = st.requestedAt;
      const line = 'Update ueber das Web-Panel angefordert. Bestaetige das Update in der Konsole: ./jarvis.sh update';
      if (process.stdout.isTTY) console.log('\n\x1b[38;5;220m[JARVIS] ' + line + '\x1b[0m');
      else console.log('[JARVIS] ' + line);
    }
  } catch { /* ignorieren */ }
}, 2000);
