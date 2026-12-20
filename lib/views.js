'use strict';

const { MODELS } = require('./models');

function shell(version) {
  const v = encodeURIComponent(version);
  const modelCatalog = MODELS.map((m) => '<div class="mc-row" data-model="' + m.name + '">' +
    '<div class="mc-info"><code>' + m.name + '</code><span>mind. ' + m.minRamGb + ' GB RAM · ' + m.minDiskGb + ' GB frei' + (m.recommended ? ' · empfohlen' : '') + '</span></div>' +
    '<span class="mc-state"></span>' +
    '<button type="button" class="btn tiny mc-load" data-model="' + m.name + '" hidden>Laden &amp; aktivieren</button>' +
    '</div>').join('\n            ');
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#05070f">
<title>JARVIS · Panel</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/base.css?v=${v}">
<link rel="stylesheet" href="/assets/style.css?v=${v}">
</head>
<body>
<div class="bg-grid" aria-hidden="true"></div>
<div class="app">
  <aside class="sidebar">
    <div class="brand">
      <div class="orb"><span></span></div>
      <div>
        <div class="brand-name">JARVIS</div>
        <div class="brand-sub">BETA 0.2 · ACTIONS</div>
      </div>
    </div>
    <nav class="nav" aria-label="Hauptmenü">
      <button class="nav-btn active" data-tab="overview"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg><span>Übersicht</span></button>
      <button class="nav-btn" data-tab="chat"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4V5z"/></svg><span>Chat</span></button>
      <button class="nav-btn" data-tab="files"><svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v11H3V6z"/></svg><span>Dateien</span></button>
      <button class="nav-btn" data-tab="updates"><svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.4 5H2l4-4 4 4H7.1A6 6 0 1 0 12 6v3l4-4-4-4v3z"/></svg><span>Updates</span></button>
    </nav>
    <div class="side-status">
      <div class="pill" id="engine-pill"><i></i><span>KI-Engine wird geprüft …</span></div>
      <div class="mode-badge">Aktionen mit Bestätigung · v__VERSION__</div>
    </div>
  </aside>

  <main class="main">
    <header class="topbar">
      <div>
        <h1 id="page-title">Übersicht</h1>
        <p id="page-sub">Systemstatus, Modell und Funktionen</p>
      </div>
      <div class="top-right"><span class="chip" id="model-chip">Modell: …</span></div>
    </header>

    <section class="tab active" id="tab-overview">
      <div class="hero card glow">
        <div class="hero-text">
          <div class="eyebrow">LOKAL · PRIVAT · MIT BESTÄTIGUNG</div>
          <h2>JARVIS · <span>Lokaler Assistent</span></h2>
          <p>JARVIS liest Systemdaten, Ordner und Dateien, beantwortet Fragen, spricht mit dir und führt Aktionen nur nach deiner Bestätigung aus: Dateien schreiben und Befehle auf diesem Gerät ausführen. Alles bleibt lokal.</p>
          <div class="hero-tags"><span class="tag">v__VERSION__</span><span class="tag">Beta 0.2</span><span class="tag green">Aktionen mit Bestätigung</span><span class="tag">Stimme</span></div>
        </div>
        <div class="hero-orb"><div class="orb big"><span></span></div></div>
      </div>

      <div class="stats">
        <div class="stat card"><div class="stat-label">CPU-Auslastung</div><div class="stat-value" id="stat-cpu">–</div><div class="meter"><div id="meter-cpu"></div></div><div class="stat-sub" id="stat-cpu-sub">–</div></div>
        <div class="stat card"><div class="stat-label">Arbeitsspeicher</div><div class="stat-value" id="stat-mem">–</div><div class="meter"><div id="meter-mem"></div></div><div class="stat-sub" id="stat-mem-sub">–</div></div>
        <div class="stat card"><div class="stat-label">Speicherplatz</div><div class="stat-value" id="stat-disk">–</div><div class="meter"><div id="meter-disk"></div></div><div class="stat-sub" id="stat-disk-sub">–</div></div>
        <div class="stat card"><div class="stat-label">System-Uptime</div><div class="stat-value" id="stat-uptime">–</div><div class="stat-sub" id="stat-uptime-sub">–</div></div>
      </div>

      <div class="grid two">
        <div class="card">
          <h3>Gerät</h3>
          <dl class="kv">
            <div><dt>Hostname</dt><dd id="info-host">–</dd></div>
            <div><dt>System</dt><dd id="info-os">–</dd></div>
            <div><dt>Architektur</dt><dd id="info-arch">–</dd></div>
            <div><dt>Node.js</dt><dd id="info-node">–</dd></div>
            <div><dt>Adressen</dt><dd id="info-ip">–</dd></div>
          </dl>
          <h4>Desktop-App</h4>
          <p class="muted">JARVIS lässt sich als eigenes App-Fenster öffnen (über einen installierten Chromium-Browser, ohne Zusatzpakete). In der Konsole: <code>./jarvis.sh desktop</code></p>
        </div>
        <div class="card">
          <h3>KI-Modell</h3>
          <p class="muted">JARVIS antwortet über die eigene lokale KI-Engine (llama.cpp) auf diesem Gerät. Wechsle jederzeit das Modell oder lade ein weiteres direkt hier herunter.</p>
          <div class="field-row">
            <select id="model-select"><option value="">Lade Modelle …</option></select>
            <button class="btn primary" id="model-save">Übernehmen</button>
          </div>
          <div class="hint" id="model-hint">–</div>
          <h4>Empfohlene Modelle</h4>
          <div class="model-catalog" id="model-catalog">
            ${modelCatalog}
          </div>
          <h4>Was JARVIS in Beta 0.2 kann</h4>
          <ul class="check-list">
            <li>Systemdaten lesen: CPU, RAM, Speicher, Netzwerk</li>
            <li>Ordner anzeigen und Textdateien lesen (max. 128 KB)</li>
            <li>Fragen auf Deutsch mit lokalem KI-Modell beantworten</li>
            <li>Stimme: Antworten vorlesen und per Mikrofon sprechen</li>
            <li>Dateien schreiben und Befehle ausführen – nur nach Bestätigung im Chat</li>
            <li>Modelle jederzeit wechseln und weitere direkt im Panel laden</li>
            <li>Desktop-App-Fenster über <code>./jarvis.sh desktop</code></li>
          </ul>
          <h4>Sicherheit</h4>
          <ul class="cross-list">
            <li>Jede Schreib- oder Befehlsaktion braucht deine Bestätigung</li>
            <li>Geschützte Dateien und Ordner bleiben gesperrt (.ssh, .env, Schlüssel)</li>
            <li>Befehle haben ein Zeitlimit; risikoreiche Befehle werden blockiert</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="tab" id="tab-chat">
      <div class="chat-wrap card">
        <div class="chat-tools">
          <button type="button" class="btn tiny" id="voice-toggle" aria-pressed="false">🔊 Stimme: aus</button>
          <button type="button" class="btn tiny" id="mic-btn" aria-pressed="false">🎤 Sprechen</button>
          <span class="hint" id="voice-hint"></span>
        </div>
        <div class="chat-log" id="chat-log"></div>
        <div class="suggest" id="chat-suggest">
          <button data-q="Wie ist der Systemstatus?">Systemstatus</button>
          <button data-q="Welche Dateien liegen im Home-Ordner?">Home-Ordner</button>
          <button data-q="Wie viel Speicherplatz ist noch frei?">Speicherplatz</button>
          <button data-q="Welche Dateien sind im Ordner ~/jarvis?">JARVIS-Ordner</button>
          <button data-q="Lege die Datei ~/jarvis-notiz.txt mit dem Inhalt 'Hallo von JARVIS' an.">Datei schreiben</button>
        </div>
        <form class="chat-form" id="chat-form">
          <textarea id="chat-input" rows="2" placeholder="Nachricht an JARVIS … (Enter = senden, Shift+Enter = neue Zeile)"></textarea>
          <button type="submit" id="chat-send">Senden</button>
        </form>
        <div class="chat-foot">Beta 0.2 · Aktionen nur mit Bestätigung · Antworten werden von der lokalen KI-Engine auf diesem Gerät erzeugt.</div>
      </div>
    </section>

    <section class="tab" id="tab-files">
      <div class="files-head">
        <div class="crumbs" id="file-crumbs">~</div>
        <div class="files-note">Ansehen · geschützte Dateien und Ordner sind gesperrt · Änderungen nur über den Chat mit Bestätigung</div>
      </div>
      <div class="file-list card" id="file-list"></div>
    </section>

    <section class="tab" id="tab-updates">
      <div class="grid two">
        <div class="card">
          <h3>Version & Update</h3>
          <dl class="kv">
            <div><dt>Version</dt><dd id="upd-version">–</dd></div>
            <div><dt>Commit</dt><dd id="upd-commit">–</dd></div>
            <div><dt>Status</dt><dd id="upd-state">–</dd></div>
          </dl>
          <div class="actions">
            <button class="btn" id="update-check">Nach Updates suchen</button>
            <button class="btn primary" id="update-request">Update anfordern</button>
          </div>
          <div id="update-result" class="update-result"></div>
        </div>
        <div class="card">
          <h3>So läuft ein Update</h3>
          <ol class="steps">
            <li>Im Panel <b>Update anfordern</b> klicken.</li>
            <li>In der Konsole <code>./jarvis.sh update</code> starten.</li>
            <li>Der Update-Screen zeigt die Änderungen und fragt nach Bestätigung mit <code>J</code>.</li>
            <li>JARVIS lädt das Update, prüft die Installation und startet neu.</li>
          </ol>
          <div class="hint">Das Update muss in der Konsole bestätigt werden. Panel und Konsole zeigen den Fortschritt live an.</div>
        </div>
      </div>
    </section>
  </main>
</div>

<div class="update-overlay hidden" id="update-overlay" role="dialog" aria-modal="true">
  <div class="update-card">
    <div class="upd-ring"><div class="upd-ring-inner"><div class="orb"><span></span></div></div></div>
    <div class="upd-badge">UPDATE-SCREEN</div>
    <h2 id="upd-title">Update angefordert</h2>
    <p id="upd-text">…</p>
    <div class="upd-bar"><div id="upd-bar-fill"></div></div>
    <div class="upd-cmd hidden" id="upd-cmd"><code>cd ~/jarvis &amp;&amp; ./jarvis.sh update</code><button class="btn tiny" id="upd-copy">Kopieren</button></div>
    <div class="upd-changes" id="upd-changes"></div>
    <div class="upd-steps" id="upd-steps"></div>
    <div class="upd-actions">
      <button class="btn" id="upd-close">Schließen</button>
      <button class="btn primary hidden" id="upd-reload">Panel neu laden</button>
    </div>
  </div>
</div>

<div class="modal hidden" id="file-modal" role="dialog" aria-modal="true">
  <div class="modal-box">
    <div class="modal-head">
      <div><div class="modal-title" id="file-title">Datei</div><div class="modal-meta" id="file-meta"></div></div>
      <button class="icon-btn" id="file-close" aria-label="Schließen">✕</button>
    </div>
    <pre id="file-content"></pre>
  </div>
</div>

<script src="/assets/app.js?v=${v}"></script>
</body>
</html>`;
}

function panelPage({ version }) {
  return shell(version).replace(/__VERSION__/g, String(version));
}

function errorPage(status, message) {
  return `<!doctype html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>JARVIS · ${status}</title>
<link rel="stylesheet" href="/assets/base.css"></head>
<body class="plain"><main class="error-page"><div class="orb"><span></span></div><h1>${status}</h1><p>${message}</p><a class="btn primary" href="/">Zurück zum Panel</a></main></body>
</html>`;
}

module.exports = { panelPage, errorPage };
