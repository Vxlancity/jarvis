'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.JARVIS_DATA_DIR ? path.resolve(process.env.JARVIS_DATA_DIR) : path.join(ROOT, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const PKG = require(path.join(ROOT, 'package.json'));
const VERSION = PKG.version;
const MODE = 'actions';
const DEFAULT_ENGINE_PORT = 11435;

function expandHome(p) {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(os.homedir(), p.slice(2));
  return p;
}

function validPort(v) {
  return Number.isInteger(v) && v > 0 && v < 65536;
}

function defaultConfig() {
  return {
    host: '127.0.0.1',
    port: 3001,
    model: 'qwen2.5:1.5b',
    enginePort: DEFAULT_ENGINE_PORT,
    readRoots: [os.homedir()]
  };
}

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadConfig() {
  const cfg = defaultConfig();
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (saved && typeof saved === 'object') {
      if (typeof saved.host === 'string' && saved.host.trim()) cfg.host = saved.host.trim();
      if (validPort(saved.port)) cfg.port = saved.port;
      if (typeof saved.model === 'string') cfg.model = saved.model.trim();
      if (validPort(saved.enginePort)) cfg.enginePort = saved.enginePort;
      if (Array.isArray(saved.readRoots)) {
        const roots = saved.readRoots.filter((r) => typeof r === 'string' && r.trim()).map((r) => expandHome(r.trim()));
        if (roots.length) cfg.readRoots = roots;
      }
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[config] Konfiguration kann nicht gelesen werden:', err.message);
  }
  if (process.env.JARVIS_HOST) cfg.host = process.env.JARVIS_HOST;
  const envPort = Number(process.env.JARVIS_PORT);
  if (process.env.JARVIS_PORT && validPort(envPort)) cfg.port = envPort;
  const envEnginePort = Number(process.env.JARVIS_ENGINE_PORT);
  if (process.env.JARVIS_ENGINE_PORT && validPort(envEnginePort)) cfg.enginePort = envEnginePort;
  if (process.env.JARVIS_MODEL) cfg.model = process.env.JARVIS_MODEL;
  return cfg;
}

function saveConfig(cfg) {
  ensureDataDir();
  const port = Number(cfg.port);
  const enginePort = Number(cfg.enginePort);
  const clean = {
    host: String(cfg.host || '127.0.0.1').trim(),
    port: validPort(port) ? port : 3001,
    model: String(cfg.model || '').trim(),
    enginePort: validPort(enginePort) ? enginePort : DEFAULT_ENGINE_PORT,
    readRoots: Array.isArray(cfg.readRoots) && cfg.readRoots.length ? cfg.readRoots.map(String) : [os.homedir()]
  };
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, CONFIG_FILE);
  return clean;
}

module.exports = { ROOT, DATA_DIR, CONFIG_FILE, PKG, VERSION, MODE, DEFAULT_ENGINE_PORT, expandHome, defaultConfig, ensureDataDir, loadConfig, saveConfig };
