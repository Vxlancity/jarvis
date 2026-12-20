'use strict';

const crypto = require('node:crypto');
const { loadConfig, VERSION, MODE } = require('./config');
const system = require('./system');
const reader = require('./reader');
const engine = require('./engine');
const actions = require('./actions');

const MAX_STEPS = 5;
const PENDING_TTL_MS = 15 * 60 * 1000;
const MAX_PENDING = 40;

const SYSTEM_PROMPT = [
  'Du bist JARVIS, ein lokaler KI-Assistent auf einem Linux-System (oft ein Raspberry Pi).',
  'Du laeufst in Version ' + VERSION + ' (Beta 0.2).',
  'Du darfst Systemdaten und Dateien lesen und Fragen beantworten.',
  'Du darfst Textdateien schreiben (write_file) und Befehle ausfuehren (run_command). Diese Aktionen werden NICHT sofort ausgefuehrt: Der Nutzer muss sie im Panel ausdruecklich bestaetigen.',
  'Erklaere kurz, was du tun willst, und warte auf die Bestaetigung. Versprich nie, dass etwas schon erledigt ist, bevor die Aktion bestaetigt wurde.',
  'Nutze Aktionen sparsam und zielgerichtet. Loesche nichts ohne klaren Auftrag und aendere keine Systemdateien ohne Not.',
  'Antworte in der Sprache des Nutzers, standardmaessig Deutsch. Sei knapp, freundlich und ehrlich.',
  'Wenn du etwas nicht weisst oder nicht lesen kannst, sage das. Erfinde keine Daten.',
  'Nutze die Werkzeuge system_info, list_dir, read_file, write_file und run_command, wenn du sie brauchst.'
].join(' ');

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'system_info',
      description: 'Liest aktuelle Systemdaten: CPU, RAM, Speicher, Uptime, Hostname, IP-Adressen.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'Listet den Inhalt eines Ordners (nur lesen). Pfad relativ zu ~ oder absolut in erlaubten Ordnern.',
      parameters: { type: 'object', properties: { path: { type: 'string', description: 'Ordnerpfad, z.B. ~ oder ~/projekte' } }, required: ['path'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Liest eine Textdatei (nur lesen, maximal 128 KB). Pfad relativ zu ~ oder absolut in erlaubten Ordnern.',
      parameters: { type: 'object', properties: { path: { type: 'string', description: 'Dateipfad, z.B. ~/README.md' } }, required: ['path'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Schreibt eine Textdatei (neu oder ueberschreiben, maximal 64 KB) in einem erlaubten Ordner. Der Nutzer muss die Aktion im Panel bestaetigen.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Dateipfad, z.B. ~/notiz.txt' },
          content: { type: 'string', description: 'Kompletter Textinhalt der Datei.' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Fuehrt einen Shell-Befehl auf diesem Geraet aus (Standard-Zeitlimit 30 Sekunden). Der Nutzer muss die Aktion im Panel bestaetigen. Risikoreiche Befehle werden blockiert.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell-Befehl, z.B. "ls -la ~/Downloads"' },
          timeoutSec: { type: 'number', description: 'Optionales Zeitlimit in Sekunden (1 bis 120).' }
        },
        required: ['command']
      }
    }
  }
];

const pending = new Map();

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
}

function parseArgs(raw) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function cleanupPending() {
  const now = Date.now();
  for (const [id, entry] of pending) {
    if (now - entry.createdAt > PENDING_TTL_MS) pending.delete(id);
  }
  while (pending.size > MAX_PENDING) {
    const first = pending.keys().next().value;
    pending.delete(first);
  }
}

async function runTool(name, args, cfg) {
  if (name === 'system_info') return system.getSystemInfo();
  if (name === 'list_dir') return reader.listDir(args && args.path ? String(args.path) : '~', cfg.readRoots);
  if (name === 'read_file') return reader.readFile(args && args.path ? String(args.path) : '', cfg.readRoots);
  return { error: 'Unbekanntes Werkzeug: ' + name };
}

function normalizeCalls(rawCalls, step) {
  return rawCalls.map((call, idx) => {
    const fn = (call && call.function) || call || {};
    const rawArgs = fn.arguments !== undefined ? fn.arguments : {};
    return {
      id: call && call.id ? String(call.id) : 'call_' + step + '_' + idx,
      type: 'function',
      function: {
        name: fn.name ? String(fn.name) : '',
        arguments: typeof rawArgs === 'string' ? rawArgs : JSON.stringify(rawArgs || {})
      }
    };
  });
}

async function runLoop(cfg, messages, usedTools, startStep) {
  let toolsAvailable = true;
  for (let step = startStep; step < MAX_STEPS; step++) {
    let reply;
    try {
      reply = await engine.chat(cfg, messages, toolsAvailable ? { tools: TOOLS } : {});
    } catch (err) {
      if (toolsAvailable && step === 0 && err && err.status === 400) {
        toolsAvailable = false;
        continue;
      }
      throw httpError(engine.friendlyError(err), 502);
    }
    const rawCalls = Array.isArray(reply.tool_calls) ? reply.tool_calls : [];
    if (!rawCalls.length) {
      const content = typeof reply.content === 'string' ? reply.content.trim() : '';
      if (!content) throw httpError('JARVIS hat eine leere Antwort geliefert.', 502);
      return { reply: content, usedTools, model: cfg.model, mode: MODE };
    }
    const calls = normalizeCalls(rawCalls, step);
    messages.push({ role: 'assistant', content: typeof reply.content === 'string' ? reply.content : '', tool_calls: calls });
    const waiting = [];
    for (const call of calls) {
      const name = call.function.name;
      const args = parseArgs(call.function.arguments);
      if (actions.isActionTool(name)) {
        const invalid = actions.validateAction(name, args, cfg);
        if (invalid) {
          usedTools.push({ name, error: invalid });
          messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ error: invalid }) });
          continue;
        }
        waiting.push({ id: call.id, name, args, desc: actions.describeAction(name, args) });
        continue;
      }
      let result;
      try {
        result = await runTool(name, args, cfg);
        usedTools.push({ name, ...(args && args.path ? { path: String(args.path) } : {}) });
      } catch (err) {
        result = { error: err.message || 'Werkzeug fehlgeschlagen.' };
        usedTools.push({ name, path: args && args.path ? String(args.path) : undefined, error: err.message });
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result).slice(0, 8000) });
    }
    if (waiting.length) {
      cleanupPending();
      const pendingId = crypto.randomUUID();
      pending.set(pendingId, { messages, calls: waiting, usedTools, createdAt: Date.now(), step });
      return {
        reply: waiting.length === 1 ? 'Ich brauche deine Bestätigung für diese Aktion:' : 'Ich brauche deine Bestätigung für diese Aktionen:',
        pendingId,
        pendingActions: waiting.map((w) => ({ id: w.id, ...w.desc })),
        usedTools,
        model: cfg.model,
        mode: MODE
      };
    }
  }
  return {
    reply: 'Ich konnte die Anfrage nicht in wenigen Schritten abschliessen. Bitte stelle die Frage genauer.',
    usedTools,
    model: cfg.model,
    mode: MODE
  };
}

async function ask(message, history) {
  const cfg = loadConfig();
  const text = String(message || '').trim();
  if (!text) throw httpError('Nachricht ist leer.', 400);
  if (text.length > 4000) throw httpError('Nachricht ist zu lang (maximal 4000 Zeichen).', 400);
  if (!cfg.model) throw httpError('Kein KI-Modell eingestellt. Bitte im Panel oder im Installer ein Modell waehlen.', 503);

  const info = await system.getSystemInfo();
  const summary = {
    hostname: info.hostname,
    distro: info.distro,
    arch: info.arch,
    node: info.node,
    uptimeSec: info.uptimeSec,
    cpu: info.cpu,
    memory: info.memory,
    disk: info.disk ? { path: info.disk.path, percent: info.disk.percent, free: info.disk.free, total: info.disk.total } : null,
    addresses: info.addresses
  };
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT + '\n\nAktueller Systemstand (Live):\n' + JSON.stringify(summary) },
    ...sanitizeHistory(history),
    { role: 'user', content: text }
  ];
  return runLoop(cfg, messages, [], 0);
}

async function resolvePending(id, approved) {
  cleanupPending();
  const key = String(id || '').trim();
  const entry = pending.get(key);
  if (!entry) throw httpError('Aktion nicht gefunden oder abgelaufen. Bitte die Anfrage neu stellen.', 404);
  pending.delete(key);
  const cfg = loadConfig();
  for (const waiting of entry.calls) {
    let result;
    if (approved) {
      try {
        result = await actions.executeAction(waiting.name, waiting.args, cfg);
        const info = { name: waiting.name };
        if (waiting.args && waiting.args.path) info.path = String(waiting.args.path);
        if (waiting.name === 'run_command' && waiting.args && waiting.args.command) info.command = String(waiting.args.command).slice(0, 120);
        entry.usedTools.push(info);
      } catch (err) {
        result = { error: err.message || 'Aktion fehlgeschlagen.' };
        actions.logEvent({ event: 'failed', tool: waiting.name, error: result.error });
        entry.usedTools.push({ name: waiting.name, error: result.error });
      }
    } else {
      result = { error: 'Der Nutzer hat die Aktion abgelehnt. Sie wurde nicht ausgeführt.' };
      const info = { event: 'rejected', tool: waiting.name };
      if (waiting.args && waiting.args.path) info.path = String(waiting.args.path);
      if (waiting.name === 'run_command' && waiting.args && waiting.args.command) info.command = String(waiting.args.command).slice(0, 300);
      actions.logEvent(info);
      entry.usedTools.push({ name: waiting.name, rejected: true });
    }
    entry.messages.push({ role: 'tool', tool_call_id: waiting.id, content: JSON.stringify(result).slice(0, 8000) });
  }
  return runLoop(cfg, entry.messages, entry.usedTools, entry.step);
}

function approve(id) {
  return resolvePending(id, true);
}

function reject(id) {
  return resolvePending(id, false);
}

module.exports = { ask, approve, reject, TOOLS, SYSTEM_PROMPT, MODE };
