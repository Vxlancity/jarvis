#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { spawnSync } = require('node:child_process');
const { ROOT } = require('../lib/config');
const { MODELS, findModel } = require('../lib/models');

const MODELS_DIR = path.join(ROOT, 'models');
const VENDOR_DIR = path.join(ROOT, 'vendor', 'llama');
const LLAMA_RELEASES_API = 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=15';
const USER_AGENT = 'jarvis-installer';

function usage() {
  console.log('JARVIS Engine-Installer');
  console.log('');
  console.log('Aufruf:');
  console.log('  node scripts/engine-install.js --engine            laedt llama.cpp nach vendor/llama/');
  console.log('  node scripts/engine-install.js --model <name>      laedt ein GGUF-Modell nach models/');
  console.log('  Zusatz: --force                                    vorhandene Dateien neu laden');
  console.log('');
  console.log('Modelle: ' + MODELS.map((m) => m.name).join(', '));
}

function formatMb(bytes) {
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function fetchJson(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' } }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location && redirects < 5) {
        res.resume();
        fetchJson(new URL(res.headers.location, url).toString(), redirects + 1).then(resolve, reject);
        return;
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        if (status < 200 || status >= 300) {
          let detail = raw.slice(0, 200);
          try { const j = JSON.parse(raw); if (j && j.message) detail = j.message; } catch { /* ignorieren */ }
          reject(new Error('HTTP ' + status + ' von ' + new URL(url).host + (detail ? ': ' + detail : '')));
          return;
        }
        try { resolve(JSON.parse(raw)); } catch { reject(new Error('Ungueltige JSON-Antwort von ' + new URL(url).host)); }
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('Zeitueberschreitung bei ' + new URL(url).host)));
  });
}

async function download(url, dest, label, redirects = 0) {
  if (redirects > 8) throw new Error('Zu viele Weiterleitungen beim Download von ' + label + '.');
  const tmp = dest + '.part';
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': USER_AGENT } }, (response) => resolve(response));
    req.on('error', reject);
    req.setTimeout(60000, () => req.destroy(new Error('Zeitueberschreitung beim Download von ' + label + '.')));
  });
  const status = res.statusCode || 0;
  if (status >= 300 && status < 400 && res.headers.location) {
    res.resume();
    return download(new URL(res.headers.location, url).toString(), dest, label, redirects + 1);
  }
  if (status !== 200) {
    res.resume();
    throw new Error('Download von ' + label + ' fehlgeschlagen (HTTP ' + status + ').');
  }
  const total = Number(res.headers['content-length']) || 0;
  console.log('  Lade ' + label + (total ? ' (' + formatMb(total) + ')' : '') + ' ...');
  let received = 0;
  let lastPrint = 0;
  const counter = new Transform({
    transform(chunk, enc, cb) {
      received += chunk.length;
      const now = Date.now();
      if (now - lastPrint > 2000) {
        lastPrint = now;
        if (total > 0) console.log('  ' + label + ': ' + Math.min(100, Math.floor((received * 100) / total)) + '% (' + formatMb(received) + ' von ' + formatMb(total) + ')');
        else console.log('  ' + label + ': ' + formatMb(received));
      }
      cb(null, chunk);
    }
  });
  const out = fs.createWriteStream(tmp);
  try {
    await pipeline(res, counter, out);
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignorieren */ }
    throw new Error('Download von ' + label + ' abgebrochen: ' + (err && err.message ? err.message : 'Netzwerkfehler'));
  }
  try {
    fs.renameSync(tmp, dest);
  } catch (err) {
    throw new Error('Datei kann nicht gespeichert werden: ' + err.message);
  }
  console.log('  ' + label + ': fertig (' + formatMb(received) + ')');
  return { bytes: received, total };
}

function platformKey() {
  if (process.platform === 'linux' && process.arch === 'x64') return 'ubuntu-x64';
  if (process.platform === 'linux' && process.arch === 'arm64') return 'ubuntu-arm64';
  if (process.platform === 'darwin' && process.arch === 'arm64') return 'macos-arm64';
  if (process.platform === 'darwin' && process.arch === 'x64') return 'macos-x64';
  return null;
}

function findFile(dir, name) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(full, name);
      if (hit) return hit;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

function verifyBinary(bin) {
  const libKey = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
  const env = { ...process.env };
  env[libKey] = VENDOR_DIR + (env[libKey] ? path.delimiter + env[libKey] : '');
  const res = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10000, cwd: VENDOR_DIR, env });
  const output = (((res.stdout || '') + (res.stderr || '')).trim().split('\n')[0]) || (res.error ? res.error.message : '');
  return { ok: res.status === 0, output };
}

function engineStartHint(output) {
  if (/libgomp/i.test(output)) return ' Es fehlt libgomp.so.1. Auf Debian/Ubuntu: sudo apt install libgomp1';
  if (/error while loading shared libraries/i.test(output)) return ' Eine Systembibliothek fehlt.';
  return '';
}

async function installEngine(force) {
  const bin = path.join(VENDOR_DIR, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
  if (fs.existsSync(bin) && !force) {
    const existing = verifyBinary(bin);
    if (existing.ok) {
      console.log('llama.cpp ist bereits installiert: ' + bin);
      return;
    }
    const hint = engineStartHint(existing.output);
    if (hint) {
      throw new Error('llama-server startet nicht: ' + (existing.output || 'unbekannter Fehler') + '.' + hint);
    }
    console.log('Vorhandene Engine startet nicht (' + (existing.output || 'unbekannter Fehler') + '). Lade sie neu ...');
  }
  const plat = platformKey();
  if (!plat) {
    throw new Error('Nicht unterstuetzte Plattform: ' + process.platform + ' ' + process.arch + '. Unterstuetzt werden Linux (x64, arm64) und macOS (x64, arm64). Auf dem Raspberry Pi wird ein 64-Bit-System (arm64) benoetigt.');
  }
  console.log('Suche neuestes llama.cpp-Release ...');
  const releases = await fetchJson(LLAMA_RELEASES_API);
  if (!Array.isArray(releases)) throw new Error('Unerwartete Antwort der GitHub-API.');
  const re = new RegExp('^llama-b\\d+-bin-' + plat + '\\.tar\\.gz$');
  let chosen = null;
  let tag = '';
  for (const rel of releases) {
    if (!rel || rel.draft || !Array.isArray(rel.assets)) continue;
    const asset = rel.assets.find((a) => a && re.test(String(a.name || '')) && a.browser_download_url);
    if (asset) {
      chosen = asset;
      tag = rel.tag_name || rel.name || '';
      break;
    }
  }
  if (!chosen) throw new Error('Kein passendes llama.cpp-Release fuer ' + plat + ' gefunden.');
  console.log('Gefunden: llama.cpp ' + tag + ' (' + chosen.name + ')');
  const archive = path.join(ROOT, 'vendor', 'llama-' + (tag || 'download') + '.tar.gz');
  await download(chosen.browser_download_url, archive, 'llama.cpp ' + tag);
  fs.rmSync(VENDOR_DIR, { recursive: true, force: true });
  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  const tar = spawnSync('tar', ['-xzf', archive, '-C', VENDOR_DIR], { encoding: 'utf8' });
  try { fs.rmSync(archive, { force: true }); } catch { /* ignorieren */ }
  if (tar.error) throw new Error('tar konnte nicht ausgefuehrt werden: ' + tar.error.message);
  if (tar.status !== 0) throw new Error('Archiv konnte nicht entpackt werden: ' + ((tar.stderr || '').trim().split('\n').slice(-1)[0] || 'tar-Fehler'));
  const found = findFile(VENDOR_DIR, 'llama-server');
  if (!found) throw new Error('llama-server wurde im Archiv nicht gefunden.');
  if (found !== bin) {
    try { fs.cpSync(path.dirname(found), VENDOR_DIR, { recursive: true, force: true }); } catch { /* ignorieren, Pfad wird unten geprueft */ }
  }
    if (!fs.existsSync(bin)) throw new Error('llama-server konnte nicht nach ' + VENDOR_DIR + ' kopiert werden.');
  fs.chmodSync(bin, 0o755);
  const check = verifyBinary(bin);
  if (!check.ok) {
    throw new Error('llama-server startet nicht: ' + (check.output || 'unbekannter Fehler') + '.' + engineStartHint(check.output));
  }
  console.log('llama.cpp ' + tag + ' ist installiert: ' + bin);
}

async function installModel(name, force) {
  const model = findModel(name);
  if (!model) {
    throw new Error('Unbekanntes Modell: ' + name + '. Verfuegbar: ' + MODELS.map((m) => m.name).join(', '));
  }
  const dest = path.join(MODELS_DIR, model.file);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0 && !force) {
    console.log('Modell ' + model.name + ' ist bereits installiert: ' + dest);
    return;
  }
  console.log('Lade Modell ' + model.name + ' (' + model.file + ', ca. ' + model.downloadGb + ' GB) ...');
  await download(model.url, dest, model.name);
  console.log('Modell ' + model.name + ' ist bereit.');
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    usage();
    process.exit(args.length ? 0 : 1);
  }
  const engineIdx = args.indexOf('--engine');
  const modelIdx = args.indexOf('--model');
  if (engineIdx === -1 && modelIdx === -1) {
    usage();
    process.exit(1);
  }
  if (engineIdx !== -1) await installEngine(force);
  if (modelIdx !== -1) {
    const name = args[modelIdx + 1];
    if (!name || name.startsWith('--')) throw new Error('Modellname fehlt. Beispiel: node scripts/engine-install.js --model qwen2.5:1.5b');
    await installModel(name, force);
  }
}

main().catch((err) => {
  console.error('  Fehler: ' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});
