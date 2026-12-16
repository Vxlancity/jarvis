'use strict';

const { loadConfig, VERSION } = require('./config');
const system = require('./system');
const reader = require('./reader');
const engine = require('./engine');

const SYSTEM_PROMPT = [
  'Du bist JARVIS, ein lokaler KI-Assistent auf einem Linux-System (oft ein Raspberry Pi).',
  'Du laeufst in Version ' + VERSION + ' im Read-Only-Modus (Beta 0.1).',
  'Du darfst nur lesen und antworten. Du kannst keine Dateien aendern, keine Befehle ausfuehren, keine Geraete steuern und nichts senden.',
  'Wenn der Nutzer eine Aenderung, Steuerung oder Aktion verlangt, erklaere kurz, dass das in Beta 0.1 nicht geht.',
  'Antworte in der Sprache des Nutzers, standardmaessig Deutsch. Sei knapp, freundlich und ehrlich.',
  'Wenn du etwas nicht weisst oder nicht lesen kannst, sage das. Erfinde keine Daten.',
  'Nutze die Werkzeuge system_info, list_dir und read_file, wenn du aktuelle Systemdaten oder Dateiinhalte brauchst.'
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
  }
];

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

async function runTool(name, args, cfg) {
  if (name === 'system_info') return system.getSystemInfo();
  if (name === 'list_dir') return reader.listDir(args && args.path ? String(args.path) : '~', cfg.readRoots);
  if (name === 'read_file') return reader.readFile(args && args.path ? String(args.path) : '', cfg.readRoots);
  return { error: 'Unbekanntes Werkzeug: ' + name };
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
    { role: 'system', content: SYSTEM_PROMPT + '\n\nAktueller Systemstand (Live, nur lesen):\n' + JSON.stringify(summary) },
    ...sanitizeHistory(history),
    { role: 'user', content: text }
  ];

  const usedTools = [];
  let toolsAvailable = true;
  for (let step = 0; step < 5; step++) {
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
      return { reply: content, usedTools, model: cfg.model, mode: 'read-only' };
    }
    const calls = rawCalls.map((call, idx) => {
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
    messages.push({ role: 'assistant', content: typeof reply.content === 'string' ? reply.content : '', tool_calls: calls });
    for (const call of calls) {
      const name = call.function.name;
      const args = parseArgs(call.function.arguments);
      let result;
      try {
        result = await runTool(name, args, cfg);
        usedTools.push({ name, path: args && args.path ? String(args.path) : undefined });
      } catch (err) {
        result = { error: err.message || 'Werkzeug fehlgeschlagen.' };
        usedTools.push({ name, path: args && args.path ? String(args.path) : undefined, error: err.message });
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result).slice(0, 8000) });
    }
  }
  return {
    reply: 'Ich konnte die Anfrage nicht in wenigen Schritten abschliessen. Bitte stelle die Frage genauer.',
    usedTools,
    model: cfg.model,
    mode: 'read-only'
  };
}

module.exports = { ask, TOOLS, SYSTEM_PROMPT };
