'use strict';

async function request(url, options, timeoutMs) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* keep null */ }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || 'HTTP ' + res.status;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

function friendlyError(err) {
  if (!err) return 'Unbekannter Fehler.';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'Ollama hat nicht rechtzeitig geantwortet.';
  const code = err.code || (err.cause && err.cause.code);
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH' || code === 'ENOTFOUND' || code === 'ECONNRESET') {
    return 'Ollama ist nicht erreichbar. Laeuft der Dienst auf dieser Adresse?';
  }
  if (err.status === 404) return 'Das Modell ist in Ollama nicht installiert. Bitte im Installer oder mit ollama pull laden.';
  return err.message || 'Unbekannter Fehler.';
}

async function listModels(baseUrl) {
  try {
    const data = await request(baseUrl + '/api/tags', { method: 'GET' }, 2500);
    const models = (data && Array.isArray(data.models) ? data.models : []).map((m) => ({
      name: m.name,
      size: m.size || null,
      modified: m.modified_at || null
    }));
    return { online: true, models };
  } catch (err) {
    return { online: false, models: [], error: friendlyError(err) };
  }
}

async function chat(baseUrl, model, messages, opts = {}) {
  const body = {
    model,
    messages,
    stream: false,
    options: { temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.3 }
  };
  if (Array.isArray(opts.tools) && opts.tools.length) body.tools = opts.tools;
  const data = await request(baseUrl + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }, opts.timeoutMs || 180000);
  if (!data || !data.message) throw new Error('Ungueltige Antwort von Ollama.');
  return data.message;
}

module.exports = { listModels, chat, friendlyError };
