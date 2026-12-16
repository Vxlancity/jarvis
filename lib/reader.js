'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const MAX_READ_BYTES = 128 * 1024;
const MAX_DIR_ENTRIES = 500;
const DENY_DIRS = new Set(['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.password-store']);
const DENY_FILES = new Set(['.netrc', '_netrc', '.npmrc', '.pypirc', '.git-credentials', 'shadow', 'gshadow', 'sudoers', 'authorized_keys']);
const DENY_PATTERNS = [
  /^\.env(\..*)?$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /\.(pem|key|p12|pfx|keystore|jks)$/i,
  /(secret|credential|password|passwd|token)/i
];

function fail(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function expandHome(p) {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(os.homedir(), p.slice(2));
  return p;
}

function realOrSelf(p) {
  try { return fs.realpathSync(p); } catch { return path.resolve(p); }
}

function normalizeRoots(roots) {
  const list = roots && roots.length ? roots : [os.homedir()];
  return list.map((r) => realOrSelf(expandHome(String(r))));
}

function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

function checkDenied(absPath, home) {
  const rel = path.relative(home, absPath);
  const parts = (rel.startsWith('..') ? absPath : rel).split(path.sep).filter(Boolean);
  for (const part of parts) {
    if (DENY_DIRS.has(part)) return true;
  }
  const base = path.basename(absPath);
  if (DENY_FILES.has(base)) return true;
  return DENY_PATTERNS.some((re) => re.test(base));
}

function pretty(p) {
  const home = os.homedir();
  if (p === home) return '~';
  if (p.startsWith(home + path.sep)) return '~' + p.slice(home.length);
  return p;
}

function resolvePath(input, roots) {
  const home = os.homedir();
  const normalizedRoots = normalizeRoots(roots);
  let raw = typeof input === 'string' ? input.trim() : '~';
  if (!raw) raw = '~';
  raw = expandHome(raw);
  const candidate = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(normalizedRoots[0], raw);
  let exists = true;
  try { fs.lstatSync(candidate); } catch { exists = false; }
  const real = exists ? realOrSelf(candidate) : candidate;
  const allowed = normalizedRoots.some((root) => isInside(root, real));
  if (!allowed) throw fail('Zugriff verweigert: Der Pfad liegt ausserhalb der erlaubten Ordner.', 403);
  if (checkDenied(real, home)) throw fail('Zugriff verweigert: Dieser Ordner oder diese Datei ist geschuetzt.', 403);
  return real;
}

function listDir(input, roots) {
  const home = os.homedir();
  const normalizedRoots = normalizeRoots(roots);
  const target = resolvePath(input, roots);
  let st;
  try { st = fs.statSync(target); } catch { throw fail('Ordner nicht gefunden.', 404); }
  if (!st.isDirectory()) throw fail('Das ist kein Ordner.', 400);
  let dirents;
  try { dirents = fs.readdirSync(target, { withFileTypes: true }); } catch { throw fail('Ordner kann nicht gelesen werden.', 403); }
  const items = [];
  for (const d of dirents) {
    const full = path.join(target, d.name);
    if (checkDenied(full, home)) continue;
    let s;
    try { s = fs.statSync(full); } catch { continue; }
    const realFull = realOrSelf(full);
    if (checkDenied(realFull, home)) continue;
    if (!normalizedRoots.some((r) => isInside(r, realFull))) continue;
    const isDir = s.isDirectory();
    items.push({
      name: d.name,
      path: full,
      display: pretty(full),
      type: isDir ? 'dir' : 'file',
      size: isDir ? null : s.size,
      modified: s.mtime.toISOString()
    });
  }
  items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }) : a.type === 'dir' ? -1 : 1));
  const isRoot = normalizedRoots.includes(target);
  const parent = isRoot ? null : path.dirname(target);
  return {
    path: target,
    display: pretty(target),
    parent: parent ? { path: parent, display: pretty(parent) } : null,
    items: items.slice(0, MAX_DIR_ENTRIES),
    total: items.length,
    truncated: items.length > MAX_DIR_ENTRIES,
    readOnly: true
  };
}

function readFile(input, roots) {
  const target = resolvePath(input, roots);
  let st;
  try { st = fs.statSync(target); } catch { throw fail('Datei nicht gefunden.', 404); }
  if (st.isDirectory()) throw fail('Das ist ein Ordner, keine Datei.', 400);
  if (!st.isFile()) throw fail('Nur normale Dateien koennen gelesen werden.', 400);
  const fd = fs.openSync(target, 'r');
  try {
    const length = Math.min(st.size, MAX_READ_BYTES);
    const buf = Buffer.alloc(length);
    const read = length > 0 ? fs.readSync(fd, buf, 0, length, 0) : 0;
    const slice = buf.subarray(0, read);
    if (slice.includes(0)) throw fail('Binaerdateien koennen nicht als Text angezeigt werden.', 415);
    return {
      path: target,
      display: pretty(target),
      content: slice.toString('utf8'),
      size: st.size,
      truncated: st.size > MAX_READ_BYTES,
      modified: st.mtime.toISOString(),
      readOnly: true
    };
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = { listDir, readFile, resolvePath, pretty, MAX_READ_BYTES };
