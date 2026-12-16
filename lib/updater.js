'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { ROOT, DATA_DIR, VERSION, ensureDataDir } = require('./config');

const STATE_FILE = path.join(DATA_DIR, 'update-state.json');
const TOKEN_FILE = path.join(os.homedir(), '.config', 'jarvis', 'token');
const REMOTE = 'origin';
const BRANCH = 'main';

function git(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: opts.timeout || 60000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  });
}

function gitQuiet(args) {
  return git(args, { timeout: 30000 }).trim();
}

function hasGit() {
  try { return fs.existsSync(path.join(ROOT, '.git')); } catch { return false; }
}

function currentCommit() {
  try { return hasGit() ? gitQuiet(['rev-parse', 'HEAD']) : null; } catch { return null; }
}

function readToken() {
  for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'JARVIS_GH_TOKEN']) {
    if (process.env[key]) return process.env[key].trim();
  }
  try { return fs.readFileSync(TOKEN_FILE, 'utf8').trim() || null; } catch { return null; }
}

function cleanGitError(err) {
  const raw = err && (err.stderr || err.message) ? String(err.stderr || err.message) : 'Unbekannter Fehler';
  return raw
    .replace(/x-access-token:[^@\s]+@/g, '***@')
    .replace(/https:\/\/[^@\s]+@/g, 'https://***@')
    .split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3).join(' | ') || 'Unbekannter Fehler';
}

function remoteUrl() {
  try { return gitQuiet(['remote', 'get-url', REMOTE]); } catch { return ''; }
}

function fetchRemote({ fetch = true } = {}) {
  if (!fetch) return;
  const refspec = 'refs/heads/' + BRANCH + ':refs/remotes/' + REMOTE + '/' + BRANCH;
  try {
    git(['fetch', '--quiet', REMOTE, refspec]);
  } catch (err) {
    const token = readToken();
    const url = remoteUrl();
    if (!token || !/github\.com/.test(url)) throw err;
    const match = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
    if (!match) throw err;
    const slug = match[1] + '/' + match[2];
    git(['fetch', '--quiet', 'https://x-access-token:' + token + '@github.com/' + slug + '.git', refspec]);
  }
}

function checkForUpdates({ fetch = true } = {}) {
  const local = currentCommit();
  if (!hasGit()) {
    return { ok: false, reason: 'no-git', message: 'Updates sind nur bei einer Git-Installation moeglich.', currentVersion: VERSION, currentCommit: null };
  }
  try {
    fetchRemote({ fetch });
  } catch (err) {
    return { ok: false, reason: 'fetch-failed', message: 'Update-Pruefung fehlgeschlagen: ' + cleanGitError(err), currentVersion: VERSION, currentCommit: local };
  }
  let remote;
  try {
    remote = gitQuiet(['rev-parse', 'refs/remotes/' + REMOTE + '/' + BRANCH]);
  } catch (err) {
    return { ok: false, reason: 'ref-failed', message: 'Update-Pruefung fehlgeschlagen: ' + cleanGitError(err), currentVersion: VERSION, currentCommit: local };
  }
  let behind = 0;
  let changes = [];
  try {
    behind = Number(gitQuiet(['rev-list', '--count', 'HEAD..refs/remotes/' + REMOTE + '/' + BRANCH])) || 0;
    const log = git(['log', '--format=%h%x09%s', 'HEAD..refs/remotes/' + REMOTE + '/' + BRANCH]);
    changes = log.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 25).map((line) => {
      const i = line.indexOf('\t');
      return i >= 0 ? { hash: line.slice(0, i), subject: line.slice(i + 1) } : { hash: '', subject: line };
    });
  } catch { /* keep defaults */ }
  return {
    ok: true,
    available: local !== remote,
    behind,
    currentCommit: local,
    remoteCommit: remote,
    currentVersion: VERSION,
    branch: BRANCH,
    changes,
    checkedAt: new Date().toISOString()
  };
}

function defaultState() {
  return { status: 'idle', updatedAt: new Date().toISOString() };
}

function readState() {
  try {
    const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (state && typeof state === 'object' && typeof state.status === 'string') return state;
  } catch { /* default */ }
  return defaultState();
}

function writeState(patch) {
  ensureDataDir();
  const next = { ...readState(), ...patch, updatedAt: new Date().toISOString() };
  try {
    const tmp = STATE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error('[updater] Update-Status kann nicht gespeichert werden:', err.message);
  }
  return next;
}

function requestUpdate() {
  return writeState({
    status: 'requested',
    requestedAt: new Date().toISOString(),
    message: null,
    changes: null,
    from: null,
    to: null,
    steps: [],
    error: null
  });
}

module.exports = {
  STATE_FILE, TOKEN_FILE, REMOTE, BRANCH, hasGit, currentCommit, readToken, fetchRemote,
  checkForUpdates, readState, writeState, requestUpdate, git, gitQuiet, cleanGitError
};
