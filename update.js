#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT, VERSION } = require('./lib/config');
const updater = require('./lib/updater');
const ui = require('./lib/update-screen');

function short(sha) {
  return sha ? String(sha).slice(0, 7) : '?';
}

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    return pkg.version || VERSION;
  } catch {
    return VERSION;
  }
}

function runSelfCheck() {
  const res = spawnSync(process.execPath, ['scripts/check.js', '--quiet'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
  const output = ((res.stdout || '') + (res.stderr || '')).trim();
  return { ok: res.status === 0, output };
}

function restartService() {
  const res = spawnSync('bash', [path.join(ROOT, 'jarvis.sh'), 'restart'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
  const output = ((res.stdout || '') + (res.stderr || '')).trim();
  if (res.status !== 0) throw new Error(output || 'Neustart fehlgeschlagen.');
  return output;
}

async function main() {
  const args = process.argv.slice(2);
  const autoConfirm = args.includes('--yes') || args.includes('-y');
  const noRestart = args.includes('--no-restart');

  if (process.stdout.isTTY) ui.clear();
  ui.banner();
  console.log('  ' + ui.C.dim + 'Update-Screen · v' + VERSION + ' · Read-Only Beta' + ui.C.reset);
  console.log('');

  if (!updater.hasGit()) {
    ui.errorBox('Kein Git-Repository gefunden', ['Updates brauchen eine Git-Installation.', 'Bitte JARVIS mit dem Installer neu installieren.']);
    updater.writeState({ status: 'failed', error: 'Keine Git-Installation.' });
    process.exit(1);
  }

  const checkTask = await ui.spinnerTask('Suche nach Updates (' + updater.REMOTE + '/' + updater.BRANCH + ')', () => updater.checkForUpdates({ fetch: true }));
  if (!checkTask.ok || !checkTask.value.ok) {
    const msg = checkTask.ok ? checkTask.value.message : checkTask.error.message;
    ui.errorBox('Update-Prüfung fehlgeschlagen', [msg]);
    updater.writeState({ status: 'failed', error: msg });
    process.exit(1);
  }
  const info = checkTask.value;
  if (!info.available) {
    ui.successBox('Alles aktuell', [
      'Version ' + info.currentVersion + ' · Commit ' + short(info.currentCommit),
      'Keine neuen Updates auf ' + updater.BRANCH + '.'
    ]);
    updater.writeState({ status: 'idle', message: 'Alles aktuell.', from: info.currentCommit, to: info.currentCommit, changes: [], error: null });
    process.exit(0);
  }

  console.log('');
  const lines = [
    ui.C.white + 'Aktuell:    ' + ui.C.reset + 'v' + info.currentVersion + '  ' + ui.C.gray + short(info.currentCommit) + ui.C.reset,
    ui.C.white + 'Verfügbar:  ' + ui.C.reset + info.behind + (info.behind === 1 ? ' neuer Commit' : ' neue Commits') + ' auf ' + updater.BRANCH + '  ' + ui.C.gray + short(info.remoteCommit) + ui.C.reset,
    '',
    ui.C.bold + 'Änderungen:' + ui.C.reset,
    ...(info.changes.length
      ? info.changes.map((c) => '  ' + ui.C.cyan + '•' + ui.C.reset + ' ' + ui.C.gray + c.hash + ui.C.reset + '  ' + c.subject)
      : ['  (keine Commit-Nachrichten verfügbar)'])
  ];
  ui.printUpdateScreen(lines);
  updater.writeState({
    status: 'pending-confirm',
    from: info.currentCommit,
    to: info.remoteCommit,
    changes: info.changes.map((c) => ({ hash: c.hash, subject: c.subject })),
    message: 'Warte auf Bestätigung in der Konsole …',
    error: null,
    steps: []
  });

  let confirmed = autoConfirm;
  if (!confirmed) {
    const answer = await ui.waitForConfirm({ prompt: 'Update jetzt installieren?' });
    if (answer.noTty) {
      ui.errorBox('Keine Konsole zum Bestätigen', ['Bitte den Update-Befehl direkt in einem Terminal ausführen:', './jarvis.sh update']);
      updater.writeState({ status: 'requested', message: 'Bestätigung in der Konsole nötig. Bitte ./jarvis.sh update in einem Terminal ausführen.' });
      process.exit(2);
    }
    confirmed = !!answer.confirmed;
  }
  if (!confirmed) {
    ui.cancelledBox('Update abgebrochen', ['JARVIS bleibt auf Version ' + info.currentVersion + '.']);
    updater.writeState({ status: 'cancelled', message: 'Update in der Konsole abgebrochen.' });
    process.exit(0);
  }

  updater.writeState({ status: 'running', step: 'prepare', message: 'Update wird vorbereitet …', from: info.currentCommit, to: info.remoteCommit, error: null, steps: [] });
  console.log('');
  await ui.progressBar(600, 'Update wird vorbereitet');

  const oldHead = info.currentCommit;
  const pull = await ui.spinnerTask('Lade neue Änderungen (git pull)', () => {
    try {
      return updater.git(['merge', '--ff-only', 'refs/remotes/' + updater.REMOTE + '/' + updater.BRANCH]);
    } catch (err) {
      throw new Error(updater.cleanGitError(err));
    }
  });
  if (!pull.ok) {
    ui.errorBox('Update fehlgeschlagen', [pull.error.message]);
    updater.writeState({ status: 'failed', step: 'pull', error: 'git pull: ' + pull.error.message, message: null });
    process.exit(1);
  }
  updater.writeState({ status: 'running', step: 'check', message: 'Prüfe Installation …' });
  const checkRun = await ui.spinnerTask('Prüfe Installation (Selbsttest)', () => runSelfCheck());
  if (!(checkRun.ok && checkRun.value.ok)) {
    const detail = checkRun.ok ? (checkRun.value.output || 'Selbsttest fehlgeschlagen.') : checkRun.error.message;
    const rollback = await ui.spinnerTask('Rolle Update zurück', () => { updater.git(['reset', '--hard', oldHead]); return true; });
    ui.errorBox('Update fehlgeschlagen und zurückgerollt', [String(detail).split('\n').slice(-6).join('\n'), rollback.ok ? 'Zurück auf Commit ' + short(oldHead) + '.' : 'Rollback fehlgeschlagen: ' + rollback.error.message]);
    updater.writeState({ status: 'failed', step: 'check', error: String(detail), rolledBack: rollback.ok, message: null });
    process.exit(1);
  }

  let restartWarning = null;
  if (!noRestart) {
    updater.writeState({ status: 'running', step: 'restart', message: 'Starte JARVIS neu …' });
    const restart = await ui.spinnerTask('Starte JARVIS neu', () => restartService());
    if (!restart.ok) restartWarning = restart.error.message;
  }
  await ui.progressBar(500, 'Fast fertig');

  const newVersion = readVersion();
  const versionLine = newVersion !== info.currentVersion
    ? 'Version ' + info.currentVersion + ' → ' + newVersion + ' · Commit ' + short(info.remoteCommit)
    : 'Version ' + newVersion + ' · Commit ' + short(info.remoteCommit);
  const doneLine = restartWarning
    ? 'Hinweis: Neustart meldet: ' + restartWarning
    : noRestart
      ? 'Update installiert. Neustart übersprungen (--no-restart).'
      : 'JARVIS läuft mit der neuen Version. Web-Panel neu laden.';
  ui.successBox('Update abgeschlossen', [versionLine, doneLine]);
  updater.writeState({
    status: 'done',
    step: 'done',
    from: oldHead,
    to: info.remoteCommit,
    error: null,
    message: restartWarning
      ? 'Update installiert, Neustart mit Hinweis: ' + restartWarning
      : noRestart
        ? 'Update installiert. Neustart übersprungen.'
        : 'Update abgeschlossen. JARVIS läuft mit der neuen Version.'
  });
  process.exit(0);
}

main().catch((err) => {
  ui.errorBox('Unerwarteter Fehler', [err && err.message ? err.message : String(err)]);
  try { updater.writeState({ status: 'failed', error: err && err.message ? err.message : String(err), message: null }); } catch { /* ignore */ }
  process.exit(1);
});
