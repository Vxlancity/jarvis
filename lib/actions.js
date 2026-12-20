'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const reader = require('./reader');
const { ROOT } = require('./config');

const MAX_WRITE_BYTES = 64 * 1024;
const MAX_OUTPUT_CHARS = 20000;
const MAX_COMMAND_CHARS = 2000;
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_TIMEOUT_MS = 120000;
const ACTION_TOOLS = Object.freeze(['write_file', 'run_command']);
const ACTION_LOG = path.join(ROOT, 'logs', 'actions.log');

// Risikoreiche Befehle werden schon vor der Bestaetigung abgelehnt.
const BLOCKED_COMMANDS = [
  { re: /\brm\s+[^\n;|&]*\s\/(?:\s|$|\*)/i, reason: 'Loeschen im Wurzelverzeichnis ist gesperrt.' },
  { re: /\bmkfs(?:\.\w+)?\b/i, reason: 'Formatieren von Datentraegern ist gesperrt.' },
  { re: /\bdd\b[^\n;|&]*\bof=\/dev\//i, reason: 'Direktes Schreiben auf Geraete ist gesperrt.' },
  { re: /\b(?:shutdown|reboot|poweroff|halt)\b/i, reason: 'Herunterfahren und Neustart sind gesperrt.' },
  { re: /:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, reason: 'Fork-Bombe ist gesperrt.' },
  { re: /\b(?:chmod|chown)\s+-R\s+[^\n;|&]*\s\/(?:\s|$)/i, reason: 'Rekursives Aendern von Rechten im Wurzelverzeichnis ist gesperrt.' },
  { re: /\b(?:useradd|userdel|visudo)\b/i, reason: 'Aendern von Benutzern oder sudo-Rechten ist gesperrt.' },
  { re: />\s*\/dev\/(?:sd|hd|nvme|mmcblk)/i, reason: 'Schreiben auf Blockgeraete ist gesperrt.' }
];

function fail(message, status) {
  const err = new Error(message);
  err.status = status || 400;
  return err;
}

function isActionTool(name) {
  return ACTION_TOOLS.includes(String(name || ''));
}

function allowedRoots(cfg) {
  if (cfg && Array.isArray(cfg.readRoots) && cfg.readRoots.length) return cfg.readRoots;
  return [os.homedir()];
}

function validateWritePath(input, cfg) {
  if (typeof input !== 'string' || !input.trim()) throw fail('Pfad fehlt.', 400);
  if (input.length > 1000 || /[\r\n\0]/.test(input)) throw fail('Ungueltiger Pfad.', 400);
  const roots = allowedRoots(cfg);
  const target = reader.resolvePath(input.trim(), roots);
  let probe = path.dirname(target);
  while (probe && probe !== path.dirname(probe)) {
    if (fs.existsSync(probe)) {
      reader.resolvePath(probe, roots);
      break;
    }
    probe = path.dirname(probe);
  }
  return target;
}

function validateWrite(args, cfg) {
  const content = args && args.content;
  if (typeof content !== 'string') throw fail('Inhalt (content) fehlt.', 400);
  if (Buffer.byteLength(content, 'utf8') > MAX_WRITE_BYTES) throw fail('Inhalt ist zu gross (maximal 64 KB).', 400);
  if (content.includes('\0')) throw fail('Binaerinhalt wird nicht unterstuetzt.', 400);
  const target = validateWritePath(args && args.path, cfg);
  let st = null;
  try { st = fs.statSync(target); } catch { /* neue Datei */ }
  if (st && st.isDirectory()) throw fail('Das Ziel ist ein Ordner, keine Datei.', 400);
  if (st && !st.isFile()) throw fail('Nur normale Dateien koennen geschrieben werden.', 400);
  return { target, content, exists: !!st };
}

function writeFile(args, cfg) {
  const { target, content, exists } = validateWrite(args || {}, cfg);
  const parent = path.dirname(target);
  try {
    fs.mkdirSync(parent, { recursive: true });
    reader.resolvePath(parent, allowedRoots(cfg));
    fs.writeFileSync(target, content, { encoding: 'utf8', mode: 0o644 });
  } catch (err) {
    if (err && err.status) throw err;
    throw fail('Datei kann nicht geschrieben werden: ' + (err && err.message ? err.message : 'Unbekannter Fehler'), 400);
  }
  return {
    ok: true,
    tool: 'write_file',
    path: target,
    display: reader.pretty(target),
    bytes: Buffer.byteLength(content, 'utf8'),
    created: !exists
  };
}

function validateCommand(args) {
  const command = String(args && (args.command !== undefined ? args.command : args.cmd) || '').trim();
  if (!command) throw fail('Befehl (command) fehlt.', 400);
  if (command.length > MAX_COMMAND_CHARS) throw fail('Befehl ist zu lang (maximal ' + MAX_COMMAND_CHARS + ' Zeichen).', 400);
  if (command.includes('\0')) throw fail('Ungueltiger Befehl.', 400);
  for (const rule of BLOCKED_COMMANDS) {
    if (rule.re.test(command)) throw fail(rule.reason, 400);
  }
  const rawTimeout = Number(args && args.timeoutSec);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0
    ? Math.min(MAX_TIMEOUT_MS, Math.max(1000, Math.round(rawTimeout * 1000)))
    : DEFAULT_TIMEOUT_MS;
  return { command, timeoutMs };
}

function runCommand(args) {
  const { command, timeoutMs } = validateCommand(args || {});
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32';
    const shell = isWin ? (process.env.ComSpec || 'cmd.exe') : '/bin/sh';
    const shellArgs = isWin ? ['/d', '/s', '/c', command] : ['-c', command];
    const options = {
      cwd: os.homedir(),
      env: { ...process.env },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    };
    if (!isWin) options.detached = true;
    let child;
    try {
      child = spawn(shell, shellArgs, options);
    } catch (err) {
      reject(fail('Befehl konnte nicht gestartet werden: ' + err.message, 500));
      return;
    }
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let timedOut = false;
    let done = false;
    const append = (current, chunk) => {
      const next = current + chunk;
      if (next.length > MAX_OUTPUT_CHARS) {
        truncated = true;
        return next.slice(0, MAX_OUTPUT_CHARS);
      }
      return next;
    };
    const killTree = () => {
      try {
        if (!isWin && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        try { child.kill('SIGKILL'); } catch { /* ignorieren */ }
      }
    };
    child.stdout.on('data', (d) => { stdout = append(stdout, d.toString('utf8')); });
    child.stderr.on('data', (d) => { stderr = append(stderr, d.toString('utf8')); });
    const timer = setTimeout(() => { timedOut = true; killTree(); }, timeoutMs);
    const finish = (payload) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(payload);
    };
    child.on('error', (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(fail('Befehl konnte nicht gestartet werden: ' + err.message, 500));
    });
    child.on('close', (code, signal) => {
      finish({
        ok: code === 0 && !timedOut,
        tool: 'run_command',
        command,
        exitCode: code,
        signal: signal || null,
        timedOut,
        stdout: stdout.trimEnd(),
        stderr: stderr.trimEnd(),
        truncated
      });
    });
  });
}

function describeAction(name, args) {
  if (name === 'write_file') {
    const target = args && typeof args.path === 'string' ? args.path : '';
    const content = args && typeof args.content === 'string' ? args.content : '';
    return {
      name,
      title: 'Datei schreiben',
      detail: target,
      preview: content.length > 1200 ? content.slice(0, 1200) + '\n... (gekuerzt)' : content,
      bytes: Buffer.byteLength(content, 'utf8')
    };
  }
  if (name === 'run_command') {
    const command = args && typeof args.command === 'string' ? args.command : '';
    return {
      name,
      title: 'Befehl ausfuehren',
      detail: 'Shell in ~',
      preview: command.length > 1200 ? command.slice(0, 1200) + ' ...' : command
    };
  }
  return { name, title: 'Aktion', detail: '', preview: '' };
}

function validateAction(name, args, cfg) {
  try {
    if (name === 'write_file') {
      validateWrite(args || {}, cfg);
      return null;
    }
    if (name === 'run_command') {
      validateCommand(args || {});
      return null;
    }
    return 'Unbekanntes Werkzeug: ' + name;
  } catch (err) {
    return err.message || 'Ungueltige Aktion.';
  }
}

function logEvent(entry) {
  try {
    fs.mkdirSync(path.dirname(ACTION_LOG), { recursive: true });
    fs.appendFileSync(ACTION_LOG, JSON.stringify({ time: new Date().toISOString(), ...entry }) + '\n');
  } catch { /* Log ist optional */ }
}

async function executeAction(name, args, cfg) {
  if (name === 'write_file') {
    const result = writeFile(args || {}, cfg);
    logEvent({ event: 'executed', tool: name, path: result.path, bytes: result.bytes });
    return result;
  }
  if (name === 'run_command') {
    const result = await runCommand(args || {});
    logEvent({ event: 'executed', tool: name, command: result.command, exitCode: result.exitCode, timedOut: result.timedOut });
    return result;
  }
  throw fail('Unbekanntes Werkzeug: ' + name, 400);
}

module.exports = {
  ACTION_TOOLS,
  ACTION_LOG,
  MAX_WRITE_BYTES,
  MAX_OUTPUT_CHARS,
  isActionTool,
  validateWritePath,
  validateWrite,
  writeFile,
  validateCommand,
  runCommand,
  describeAction,
  validateAction,
  executeAction,
  logEvent
};
