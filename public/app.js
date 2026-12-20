'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const state = {
    tab: 'overview',
    status: null,
    chat: [],
    busy: false,
    filePath: null,
    overlayOpen: false,
    overlayDismissedKey: null,
    lastUpdate: null,
    voiceOut: false,
    recognition: null,
    audio: null,
    pendingBusy: false,
    lastJobKey: null
  };
  const TITLES = {
    overview: ['Übersicht', 'Systemstatus, Modell und Funktionen'],
    chat: ['Chat', 'Fragen an JARVIS · Mit Sprache und Aktionen'],
    files: ['Dateien', 'Ordner und Dateien ansehen'],
    updates: ['Updates', 'Update anfordern und in der Konsole bestätigen']
  };
  const RUN_ORDER = ['prepare', 'pull', 'check', 'restart'];
  const RUN_LABELS = {
    prepare: 'Update vorbereiten',
    pull: 'Änderungen laden',
    check: 'Installation prüfen',
    restart: 'JARVIS neu starten'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function api(path, options = {}) {
    const opts = { method: options.method || 'GET', headers: {} };
    if (options.body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(options.body);
    }
    let res;
    try {
      res = await fetch('/api' + path, opts);
    } catch (e) {
      throw new Error('Keine Verbindung zu JARVIS.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) throw new Error(data && data.error ? data.error : 'Fehler ' + res.status);
    return data;
  }

  function fmtBytes(n) {
    if (n == null) return '–';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let v = Number(n);
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
    return (i === 0 ? Math.round(v) : v.toFixed(v >= 100 ? 0 : 1)) + ' ' + units[i];
  }

  function fmtUptime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm ' + (sec % 60) + 's';
  }

  function fmtDate(iso) {
    if (!iso) return '–';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '–';
    return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function switchTab(tab) {
    if (!TITLES[tab]) return;
    state.tab = tab;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + tab));
    $('page-title').textContent = TITLES[tab][0];
    $('page-sub').textContent = TITLES[tab][1];
    if (tab === 'files' && !state.filePath) loadFiles('~');
    if (tab === 'chat') setTimeout(() => $('chat-input').focus(), 60);
  }

  async function loadStatus() {
    const pill = $('engine-pill');
    try {
      const s = await api('/status');
      state.status = s;
      pill.classList.toggle('ok', !!s.engineOnline);
      pill.classList.toggle('off', !s.engineOnline && !s.engineLoading);
      pill.querySelector('span').textContent = s.engineOnline
        ? 'KI-Engine bereit · ' + s.models.length + (s.models.length === 1 ? ' Modell' : ' Modelle')
        : s.engineLoading
          ? 'KI-Engine lädt Modell …'
          : 'KI-Engine nicht erreichbar';
      $('model-chip').textContent = 'Modell: ' + (s.model || 'keins');
      updateModelSelect(s);
      renderModelCatalog(s);
      updateModelHint(s);
      $('upd-version').textContent = 'v' + s.version;
      $('upd-commit').textContent = s.commit ? s.commit.slice(0, 7) : 'kein Git';
      renderUpdateState(s.update);
    } catch (e) {
      pill.classList.remove('ok');
      pill.classList.add('off');
      pill.querySelector('span').textContent = 'JARVIS nicht erreichbar';
    }
  }

  function updateModelSelect(s) {
    const select = $('model-select');
    const names = (s.models || []).map((m) => m.name);
    const key = names.join('|') + '##' + (s.model || '');
    if (select.dataset.built === key) return;
    select.innerHTML = '';
    names.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name + (name === s.model ? '  (aktiv)' : '');
      select.appendChild(opt);
    });
    if (!names.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Kein Modell installiert';
      select.appendChild(opt);
    } else {
      select.value = s.model && names.includes(s.model) ? s.model : names[0];
    }
    select.dataset.built = key;
  }

  function renderModelCatalog(s) {
    const installed = new Set((s.models || []).map((m) => m.name));
    const downloading = s.modelDownload && s.modelDownload.status === 'downloading' ? s.modelDownload.model : null;
    document.querySelectorAll('#model-catalog .mc-row').forEach((row) => {
      const name = row.dataset.model;
      const isInstalled = installed.has(name);
      const stateEl = row.querySelector('.mc-state');
      const btn = row.querySelector('.mc-load');
      row.classList.toggle('installed', isInstalled);
      stateEl.textContent = isInstalled ? (name === s.model ? 'aktiv' : 'installiert') : '';
      btn.hidden = isInstalled;
      btn.disabled = !!downloading;
      btn.textContent = downloading === name ? 'Lädt …' : 'Laden & aktivieren';
    });
  }

  function updateModelHint(s) {
    const hint = $('model-hint');
    const names = (s.models || []).map((m) => m.name);
    const job = s.modelDownload || { status: 'idle', model: null };
    const jobKey = (job.model || '') + ':' + (job.status || 'idle');
    const prev = state.lastJobKey;
    state.lastJobKey = jobKey;
    if (job.status === 'downloading') {
      hint.textContent = 'Lade ' + job.model + ' … ' + (job.percent ? job.percent + ' %' : '') + (job.line && job.line !== 'Download wird vorbereitet ...' ? ' · ' + job.line : '');
      return;
    }
    if (prev !== null && prev !== jobKey && job.status === 'done' && job.model) {
      hint.textContent = 'Modell ' + job.model + ' geladen' + (job.activated ? ' und aktiv.' : '.');
      return;
    }
    if (prev !== null && prev !== jobKey && job.status === 'error' && job.model) {
      hint.textContent = 'Download fehlgeschlagen: ' + (job.error || 'Unbekannter Fehler.');
      return;
    }
    if (!s.engineOnline) {
      if (s.engineLoading) {
        hint.textContent = 'Das Modell wird geladen … Das kann einen Moment dauern.';
      } else {
        hint.textContent = 'Die lokale KI-Engine ist nicht erreichbar' + (s.engineError ? ': ' + s.engineError : '.') + ' In der Konsole neu starten: ./jarvis.sh restart';
      }
    } else if (!names.length) {
      hint.textContent = 'Die Engine läuft, aber es ist kein Modell installiert. Lade unten ein Modell oder in der Konsole: node scripts/engine-install.js --model ' + (s.model || 'qwen2.5:1.5b');
    } else {
      hint.textContent = 'Installierte Modelle: ' + names.length + '. Beim Wechsel wird die Engine neu gestartet. Weitere Modelle lassen sich unten laden und aktivieren.';
    }
  }

  async function loadSystem() {
    try {
      const s = await api('/system');
      $('stat-cpu').textContent = s.cpu.usagePercent == null ? '–' : s.cpu.usagePercent + ' %';
      $('meter-cpu').style.width = Math.min(100, s.cpu.usagePercent || 0) + '%';
      $('stat-cpu-sub').textContent = s.cpu.cores + ' Kerne · Last ' + s.cpu.load.join(' / ');
      $('stat-mem').textContent = s.memory.percent + ' %';
      $('meter-mem').style.width = Math.min(100, s.memory.percent || 0) + '%';
      $('stat-mem-sub').textContent = fmtBytes(s.memory.used) + ' von ' + fmtBytes(s.memory.total);
      if (s.disk) {
        $('stat-disk').textContent = s.disk.percent + ' %';
        $('meter-disk').style.width = Math.min(100, s.disk.percent || 0) + '%';
        $('stat-disk-sub').textContent = fmtBytes(s.disk.free) + ' frei von ' + fmtBytes(s.disk.total);
      } else {
        $('stat-disk').textContent = '–';
        $('stat-disk-sub').textContent = 'nicht verfügbar';
      }
      $('stat-uptime').textContent = fmtUptime(s.uptimeSec);
      $('stat-uptime-sub').textContent = 'JARVIS seit ' + fmtUptime(s.jarvisUptimeSec);
      $('info-host').textContent = s.hostname;
      $('info-os').textContent = s.distro || s.os;
      $('info-arch').textContent = s.arch + ' · ' + s.os;
      $('info-node').textContent = s.node;
      $('info-ip').textContent = s.addresses && s.addresses.length ? s.addresses.map((a) => a.address).join(', ') : 'keine Netzwerkadresse';
    } catch (e) { /* Übersicht bleibt bei alten Werten */ }
  }

  function addMsg(role, text, meta) {
    const log = $('chat-log');
    const div = document.createElement('div');
    div.className = 'msg ' + role;
    div.textContent = text;
    if (meta) {
      const m = document.createElement('span');
      m.className = 'meta';
      m.textContent = meta;
      div.appendChild(m);
    }
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function welcomeChat() {
    if ($('chat-log').children.length) return;
    addMsg('bot', 'JARVIS liest Systemdaten, Ordner und Dateien. Dateien schreiben und Befehle ausführen führt JARVIS nur nach deiner Bestätigung im Chat aus.');
  }

  function setVoiceHint(text) {
    const el = $('voice-hint');
    if (el) el.textContent = text || '';
  }

  function stopSpeaking() {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* ok */ }
    if (state.audio) {
      try { state.audio.pause(); } catch (e) { /* ok */ }
      state.audio = null;
    }
  }

  function pickVoice() {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      return voices.find((v) => /^de/i.test(v.lang)) || null;
    } catch (e) {
      return null;
    }
  }

  async function speak(text) {
    if (!state.voiceOut) return;
    const clean = String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/[*#_>]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1500);
    if (!clean) return;
    stopSpeaking();
    const hasSynth = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
    if (hasSynth) {
      const voice = pickVoice();
      if (voice) {
        try {
          const u = new window.SpeechSynthesisUtterance(clean);
          u.lang = 'de-DE';
          u.voice = voice;
          u.rate = 1;
          u.pitch = 1;
          window.speechSynthesis.speak(u);
          return;
        } catch (e) { /* Fallback unten */ }
      }
    }
    try {
      const res = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean })
      });
      if (!res.ok) {
        if (hasSynth) {
          try {
            const u = new window.SpeechSynthesisUtterance(clean);
            u.lang = 'de-DE';
            window.speechSynthesis.speak(u);
            return;
          } catch (e) { /* ignorieren */ }
        }
        setVoiceHint('Keine Stimme verfügbar. Tipp: espeak-ng installieren (sudo apt install espeak-ng).');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      state.audio = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (state.audio === audio) state.audio = null;
      };
      audio.play().catch(() => setVoiceHint('Audio konnte nicht abgespielt werden.'));
    } catch (e) { /* ignorieren */ }
  }

  function toggleListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = $('mic-btn');
    if (!SR) return;
    if (state.recognition) {
      try { state.recognition.stop(); } catch (e) { /* ok */ }
      return;
    }
    stopSpeaking();
    const rec = new SR();
    const base = $('chat-input').value.trim();
    rec.lang = 'de-DE';
    rec.interimResults = true;
    rec.continuous = false;
    state.recognition = rec;
    mic.classList.add('recording');
    mic.textContent = '■ Stop';
    mic.setAttribute('aria-pressed', 'true');
    setVoiceHint('Höre zu …');
    rec.onresult = (ev) => {
      let text = '';
      for (let i = 0; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
      $('chat-input').value = (base ? base + ' ' : '') + text.trim();
      $('chat-input').focus();
    };
    rec.onerror = (ev) => {
      const map = {
        'not-allowed': 'Mikrofon ist nicht erlaubt.',
        'no-speech': 'Keine Sprache erkannt.',
        'audio-capture': 'Kein Mikrofon gefunden.',
        network: 'Spracherkennung braucht eine Netzwerkverbindung des Browsers.'
      };
      setVoiceHint(map[ev.error] || 'Spracheingabe-Fehler: ' + ev.error);
    };
    rec.onend = () => {
      state.recognition = null;
      mic.classList.remove('recording');
      mic.textContent = '🎤 Sprechen';
      mic.setAttribute('aria-pressed', 'false');
      if ($('voice-hint').textContent === 'Höre zu …') setVoiceHint('');
    };
    try {
      rec.start();
    } catch (e) {
      state.recognition = null;
      mic.classList.remove('recording');
      mic.textContent = '🎤 Sprechen';
      mic.setAttribute('aria-pressed', 'false');
      setVoiceHint('Spracheingabe konnte nicht gestartet werden.');
    }
  }

  function setupVoice() {
    try { state.voiceOut = localStorage.getItem('jarvis_voice_out') === '1'; } catch (e) { state.voiceOut = false; }
    const toggle = $('voice-toggle');
    const applyToggle = () => {
      toggle.textContent = state.voiceOut ? '🔊 Stimme: an' : '🔊 Stimme: aus';
      toggle.setAttribute('aria-pressed', state.voiceOut ? 'true' : 'false');
    };
    applyToggle();
    toggle.addEventListener('click', () => {
      state.voiceOut = !state.voiceOut;
      try { localStorage.setItem('jarvis_voice_out', state.voiceOut ? '1' : '0'); } catch (e) { /* ok */ }
      applyToggle();
      if (!state.voiceOut) stopSpeaking();
      setVoiceHint(state.voiceOut ? 'JARVIS liest Antworten vor.' : '');
    });
    const mic = $('mic-btn');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      mic.disabled = true;
      mic.title = 'Spracheingabe wird von diesem Browser nicht unterstützt.';
    } else {
      mic.addEventListener('click', toggleListening);
    }
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = () => { /* Stimmen sind geladen */ };
        window.speechSynthesis.getVoices();
      }
    } catch (e) { /* ok */ }
  }

  function metaFor(res) {
    const tools = Array.isArray(res.usedTools) && res.usedTools.length
      ? res.usedTools.map((t) => t.name + (t.path ? ' (' + t.path + ')' : t.command ? ' (' + String(t.command).slice(0, 60) + ')' : '')).join(', ')
      : null;
    const parts = ['Modell: ' + res.model];
    if (tools) parts.push('Werkzeuge: ' + tools);
    if (res.pendingId) parts.push('Bestätigung nötig');
    return parts.join(' · ');
  }

  function applyChatResult(res) {
    if (res && res.reply) {
      addMsg('bot', res.reply, metaFor(res));
      state.chat.push({ role: 'assistant', content: res.reply });
      if (state.chat.length > 24) state.chat = state.chat.slice(-24);
      speak(res.reply);
    }
    if (res && res.pendingId && Array.isArray(res.pendingActions) && res.pendingActions.length) {
      renderPendingActions(res);
    }
  }

  function renderPendingActions(res) {
    const log = $('chat-log');
    const card = document.createElement('div');
    card.className = 'msg bot action-card';
    const head = document.createElement('div');
    head.className = 'action-head';
    head.textContent = 'Aktion bestätigen';
    card.appendChild(head);
    res.pendingActions.forEach((a) => {
      const item = document.createElement('div');
      item.className = 'action-item';
      const title = document.createElement('div');
      title.className = 'action-title';
      title.textContent = a.title || a.name;
      item.appendChild(title);
      if (a.detail) {
        const detail = document.createElement('div');
        detail.className = 'action-detail';
        detail.textContent = a.detail;
        item.appendChild(detail);
      }
      if (a.preview) {
        const pre = document.createElement('pre');
        pre.className = 'action-preview';
        pre.textContent = a.preview;
        item.appendChild(pre);
      }
      card.appendChild(item);
    });
    const buttons = document.createElement('div');
    buttons.className = 'action-buttons';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn primary tiny';
    okBtn.textContent = 'Ausführen';
    const noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.className = 'btn tiny';
    noBtn.textContent = 'Ablehnen';
    const status = document.createElement('span');
    status.className = 'hint';
    buttons.appendChild(okBtn);
    buttons.appendChild(noBtn);
    buttons.appendChild(status);
    card.appendChild(buttons);
    log.appendChild(card);
    log.scrollTop = log.scrollHeight;

    async function resolve(approved) {
      if (state.pendingBusy) return;
      state.pendingBusy = true;
      okBtn.disabled = true;
      noBtn.disabled = true;
      status.textContent = approved ? 'Führe aus …' : 'Lehne ab …';
      try {
        const r = await api(approved ? '/actions/approve' : '/actions/reject', { method: 'POST', body: { id: res.pendingId } });
        status.textContent = approved ? 'Erledigt.' : 'Abgelehnt.';
        okBtn.remove();
        noBtn.remove();
        applyChatResult(r);
      } catch (e) {
        status.textContent = '';
        okBtn.disabled = false;
        noBtn.disabled = false;
        addMsg('error', e.message);
      }
      state.pendingBusy = false;
    }
    okBtn.addEventListener('click', () => resolve(true));
    noBtn.addEventListener('click', () => resolve(false));
  }

  async function sendChat(text) {
    const msg = String(text || '').trim();
    if (!msg || state.busy) return;
    stopSpeaking();
    welcomeChat();
    state.busy = true;
    $('chat-send').disabled = true;
    $('chat-input').value = '';
    const history = state.chat.slice(-12);
    addMsg('user', msg);
    state.chat.push({ role: 'user', content: msg });
    if (state.chat.length > 24) state.chat = state.chat.slice(-24);
    const log = $('chat-log');
    const typing = document.createElement('div');
    typing.className = 'msg bot typing';
    typing.innerHTML = '<span></span><span></span><span></span>';
    log.appendChild(typing);
    log.scrollTop = log.scrollHeight;
    try {
      const res = await api('/chat', { method: 'POST', body: { message: msg, history } });
      typing.remove();
      applyChatResult(res);
    } catch (e) {
      typing.remove();
      addMsg('error', e.message);
    }
    state.busy = false;
    $('chat-send').disabled = false;
    $('chat-input').focus();
  }

  function fileRow(it) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'file-row' + (it.parent ? ' parent' : '');
    const icon = it.parent ? '↩' : it.type === 'dir' ? '📁' : '📄';
    const meta = it.parent ? '' : it.type === 'dir' ? 'Ordner' : fmtBytes(it.size) + ' · ' + fmtDate(it.modified);
    b.innerHTML = '<span class="fi">' + icon + '</span><span class="fname">' + esc(it.name) + '</span><span class="fmeta">' + esc(meta) + '</span>';
    b.addEventListener('click', () => {
      if (it.type === 'dir' || it.parent) loadFiles(it.path);
      else openFile(it.path);
    });
    return b;
  }

  function renderCrumbs(data) {
    const crumbs = $('file-crumbs');
    crumbs.innerHTML = '';
    const display = data.display || '~';
    const isHome = display === '~';
    const tilde = display.startsWith('~');
    const base = isHome ? '~' : tilde ? '~/' : '/';
    const rest = isHome ? '' : tilde ? display.slice(2) : display.replace(/^\/+/, '');
    const parts = rest ? rest.split('/').filter(Boolean) : [];
    const segs = [{ label: isHome ? '~' : base === '~/' ? '~' : '/', path: isHome ? '~' : base }];
    let acc = segs[0].path;
    parts.forEach((p) => {
      acc = acc === '~' ? '~/' + p : acc.endsWith('/') ? acc + p : acc + '/' + p;
      segs.push({ label: p, path: acc });
    });
    segs.forEach((seg, i) => {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'sep';
        sep.textContent = '/';
        crumbs.appendChild(sep);
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = seg.label;
      b.addEventListener('click', () => loadFiles(seg.path));
      crumbs.appendChild(b);
    });
  }

  async function loadFiles(path) {
    const list = $('file-list');
    list.innerHTML = '<div class="empty">Lade Ordner …</div>';
    try {
      const data = await api('/files?path=' + encodeURIComponent(path || '~'));
      state.filePath = data.path;
      renderCrumbs(data);
      list.innerHTML = '';
      if (data.parent) list.appendChild(fileRow({ name: '..', path: data.parent.path, type: 'dir', parent: true }));
      if (!data.items.length) list.insertAdjacentHTML('beforeend', '<div class="empty">Dieser Ordner ist leer.</div>');
      data.items.forEach((it) => list.appendChild(fileRow(it)));
      if (data.truncated) {
        list.insertAdjacentHTML('beforeend', '<div class="empty">Zu viele Einträge – nur die ersten ' + data.items.length + ' von ' + data.total + ' werden angezeigt.</div>');
      }
    } catch (e) {
      list.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }

  async function openFile(path) {
    const modal = $('file-modal');
    $('file-title').textContent = path;
    $('file-meta').textContent = 'Lade Datei …';
    $('file-content').textContent = '';
    modal.classList.remove('hidden');
    try {
      const data = await api('/file?path=' + encodeURIComponent(path));
      $('file-title').textContent = data.display;
      $('file-meta').textContent = fmtBytes(data.size) + ' · geändert ' + fmtDate(data.modified) + (data.truncated ? ' · gekürzt auf 128 KB' : '');
      $('file-content').textContent = data.content;
    } catch (e) {
      $('file-meta').textContent = 'Fehler';
      $('file-content').textContent = e.message;
    }
  }

  function statusLabel(s) {
    const map = {
      idle: 'Bereit',
      requested: 'Wartet auf Bestätigung in der Konsole',
      'pending-confirm': 'Warte auf Bestätigung in der Konsole …',
      running: 'Update läuft …',
      done: 'Update abgeschlossen',
      cancelled: 'Update abgebrochen',
      failed: 'Update fehlgeschlagen'
    };
    return map[s] || s || '–';
  }

  function renderUpdateState(u) {
    if (!u) return;
    state.lastUpdate = u;
    const status = u.status || 'idle';
    $('upd-state').textContent = statusLabel(status);
    const overlay = $('update-overlay');
    const card = overlay.querySelector('.update-card');
    const bar = overlay.querySelector('.upd-bar');
    const fill = $('upd-bar-fill');
    const title = $('upd-title');
    const text = $('upd-text');
    const cmd = $('upd-cmd');
    const changes = $('upd-changes');
    const stepsEl = $('upd-steps');
    const closeBtn = $('upd-close');
    const reloadBtn = $('upd-reload');

    if (status === 'idle') {
      overlay.classList.add('hidden');
      state.overlayOpen = false;
      return;
    }
    const active = ['requested', 'pending-confirm', 'running'].includes(status);
    const terminal = ['done', 'failed', 'cancelled'].includes(status);
    const dismissed = state.overlayDismissedKey === u.updatedAt;
    const show = (active && !(status === 'requested' && dismissed)) || (terminal && state.overlayOpen && !dismissed);
    overlay.classList.toggle('hidden', !show);
    if (!show) return;
    state.overlayOpen = true;

    card.classList.toggle('done', status === 'done');
    card.classList.toggle('failed', status === 'failed' || status === 'cancelled');
    bar.classList.toggle('busy', active);
    cmd.classList.toggle('hidden', status !== 'requested');
    reloadBtn.classList.toggle('hidden', status !== 'done');
    closeBtn.classList.toggle('hidden', ['pending-confirm', 'running'].includes(status));

    const widths = { requested: 30, 'pending-confirm': 55, running: 82, done: 100, failed: 100, cancelled: 100 };
    fill.style.width = (widths[status] || 10) + '%';
    fill.style.background = status === 'failed' ? 'linear-gradient(90deg, #fb7185, #f59e0b)' : status === 'cancelled' ? 'linear-gradient(90deg, #fbbf24, #94a3b8)' : status === 'done' ? 'linear-gradient(90deg, #34d399, #22d3ee)' : '';

    const titles = {
      requested: 'Update angefordert',
      'pending-confirm': 'Warte auf Bestätigung',
      running: 'Update läuft',
      done: 'Update abgeschlossen',
      failed: 'Update fehlgeschlagen',
      cancelled: 'Update abgebrochen'
    };
    title.textContent = titles[status] || 'Update';
    if (status === 'requested') {
      text.textContent = 'Ein Terminal öffnen und das Update in der Konsole bestätigen. Der Update-Screen zeigt die Änderungen und wartet auf eine Bestätigung.';
    } else if (status === 'pending-confirm') {
      text.textContent = 'Der Update-Screen läuft in der Konsole. J startet das Update, N bricht ab.';
    } else if (status === 'running') {
      text.textContent = u.message || 'Änderungen werden geladen, die Installation wird geprüft und JARVIS startet neu.';
    } else if (status === 'done') {
      text.textContent = u.message || 'JARVIS läuft mit der neuen Version. Panel neu laden.';
    } else if (status === 'cancelled') {
      text.textContent = u.message || 'Das Update wurde in der Konsole abgebrochen.';
    } else if (status === 'failed') {
      text.textContent = u.error || u.message || 'Beim Update ist ein Fehler aufgetreten.';
    }

    if (Array.isArray(u.changes) && u.changes.length) {
      changes.innerHTML = u.changes.map((c) => '<div class="ch"><code>' + esc(c.hash) + '</code><span>' + esc(c.subject) + '</span></div>').join('');
    } else {
      changes.innerHTML = '';
    }

    const showSteps = status === 'running' || status === 'done';
    stepsEl.style.display = showSteps ? 'grid' : 'none';
    if (showSteps) {
      const currentIdx = status === 'done' ? RUN_ORDER.length : Math.max(0, RUN_ORDER.indexOf(u.step || 'prepare'));
      stepsEl.innerHTML = RUN_ORDER.map((key, idx) => {
        const cls = status === 'done' || idx < currentIdx ? 'done' : idx === currentIdx ? 'active' : '';
        const mark = cls === 'done' ? '✓' : '';
        return '<div class="ustep ' + cls + '"><span class="dot">' + mark + '</span><span>' + RUN_LABELS[key] + '</span></div>';
      }).join('');
    }
  }

  async function pollUpdate() {
    try {
      const u = await api('/update/status');
      renderUpdateState(u);
    } catch (e) { /* Panel bleibt stehen, wenn der Server kurz neu startet */ }
  }

  async function checkUpdates() {
    const out = $('update-result');
    const btn = $('update-check');
    btn.disabled = true;
    out.innerHTML = '<div class="box">Prüfe auf Updates …</div>';
    try {
      const r = await api('/update/check', { method: 'POST' });
      if (!r.ok) {
        out.innerHTML = '<div class="box err">' + esc(r.message || 'Update-Prüfung fehlgeschlagen.') + '</div>';
      } else if (!r.available) {
        out.innerHTML = '<div class="box ok">Alles aktuell · v' + esc(r.currentVersion) + ' (' + esc((r.currentCommit || '').slice(0, 7)) + ')</div>';
      } else {
        const list = (r.changes || []).map((c) => '<li><code>' + esc(c.hash) + '</code>' + esc(c.subject) + '</li>').join('');
        out.innerHTML = '<div class="box warn"><b>' + r.behind + (r.behind === 1 ? ' neuer Commit' : ' neue Commits') + '</b> auf ' + esc(r.branch) + '<ul>' + list + '</ul></div>';
      }
    } catch (e) {
      out.innerHTML = '<div class="box err">' + esc(e.message) + '</div>';
    }
    btn.disabled = false;
  }

  function bind() {
    document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

    $('model-save').addEventListener('click', async () => {
      const model = $('model-select').value;
      if (!model) return;
      const btn = $('model-save');
      btn.disabled = true;
      $('model-hint').textContent = 'Wechsle Modell zu ' + model + ' … Engine startet neu.';
      try {
        await api('/model', { method: 'POST', body: { model } });
        await loadStatus();
      } catch (e) {
        $('model-hint').textContent = e.message;
      }
      btn.disabled = false;
    });

    $('model-catalog').addEventListener('click', async (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.mc-load') : null;
      if (!btn) return;
      const model = btn.dataset.model;
      if (!model) return;
      btn.disabled = true;
      $('model-hint').textContent = 'Starte Download von ' + model + ' …';
      try {
        await api('/model', { method: 'POST', body: { model, download: true } });
        await loadStatus();
      } catch (err) {
        $('model-hint').textContent = err.message;
        btn.disabled = false;
      }
    });

    $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); sendChat($('chat-input').value); });
    $('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault(); sendChat($('chat-input').value);
      }
    });
    document.querySelectorAll('#chat-suggest button').forEach((b) => b.addEventListener('click', () => sendChat(b.dataset.q)));

    $('file-close').addEventListener('click', () => $('file-modal').classList.add('hidden'));
    $('file-modal').addEventListener('click', (e) => { if (e.target === $('file-modal')) $('file-modal').classList.add('hidden'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('file-modal').classList.add('hidden'); });

    $('update-check').addEventListener('click', checkUpdates);
    $('update-request').addEventListener('click', async () => {
      const btn = $('update-request');
      btn.disabled = true;
      try {
        const r = await api('/update/request', { method: 'POST' });
        state.overlayDismissedKey = null;
        renderUpdateState(r.state);
      } catch (e) {
        $('update-result').innerHTML = '<div class="box err">' + esc(e.message) + '</div>';
      }
      btn.disabled = false;
    });
    $('upd-copy').addEventListener('click', async () => {
      const cmdText = 'cd ~/jarvis && ./jarvis.sh update';
      try {
        await navigator.clipboard.writeText(cmdText);
        $('upd-copy').textContent = 'Kopiert';
        setTimeout(() => { $('upd-copy').textContent = 'Kopieren'; }, 1600);
      } catch (e) {
        $('upd-copy').textContent = 'Bitte manuell kopieren';
      }
    });
    $('upd-close').addEventListener('click', () => {
      $('update-overlay').classList.add('hidden');
      state.overlayOpen = false;
      state.overlayDismissedKey = (state.lastUpdate && state.lastUpdate.updatedAt) || String(Date.now());
    });
    $('upd-reload').addEventListener('click', () => location.reload());
  }

  function init() {
    bind();
    setupVoice();
    welcomeChat();
    loadStatus();
    loadSystem();
    pollUpdate();
    setInterval(pollUpdate, 1800);
    setInterval(() => { if (state.tab === 'overview') loadSystem(); }, 8000);
    setInterval(loadStatus, 20000);
    setInterval(() => {
      if (state.status && state.status.modelDownload && state.status.modelDownload.status === 'downloading') loadStatus();
    }, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
