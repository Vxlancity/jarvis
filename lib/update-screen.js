'use strict';

const C = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  cyan: '\x1b[38;5;45m', violet: '\x1b[38;5;141m', green: '\x1b[38;5;48m',
  yellow: '\x1b[38;5;220m', red: '\x1b[38;5;203m', white: '\x1b[97m', gray: '\x1b[38;5;245m'
};

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

const LETTERS = {
  J: ['  ███', '    █', '    █', '█   █', ' ███ '],
  A: [' ███ ', '█   █', '█████', '█   █', '█   █'],
  R: ['████ ', '█   █', '████ ', '█  █ ', '█   █'],
  V: ['█   █', '█   █', '█   █', ' █ █ ', '  █  '],
  I: ['███', ' █ ', ' █ ', ' █ ', '███'],
  S: [' ████', '█    ', ' ███ ', '    █', '████ ']
};

function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;]*m/g, '');
}

function logoLines() {
  const rows = ['', '', '', '', ''];
  const word = 'JARVIS';
  for (let i = 0; i < word.length; i++) {
    const glyph = LETTERS[word[i]];
    for (let r = 0; r < 5; r++) rows[r] += (i ? ' ' : '') + glyph[r];
  }
  return rows;
}

function clear() {
  process.stdout.write('\x1b[2J\x1b[H');
}

function banner() {
  const rows = logoLines();
  const colors = [C.cyan, C.cyan, C.cyan, C.violet, C.violet];
  console.log('');
  rows.forEach((row, i) => console.log('   ' + colors[i] + C.bold + row + C.reset));
  console.log('');
}

function rule() {
  return '  ' + C.violet + '─'.repeat(62) + C.reset;
}

function printUpdateScreen(lines) {
  console.log(rule());
  console.log('  ' + C.bold + C.white + 'JARVIS · UPDATE-SCREEN' + C.reset + '   ' + C.dim + 'Bestätigung ist in der Konsole nötig.' + C.reset);
  console.log(rule());
  console.log('');
  for (const line of lines) console.log('  ' + line);
  console.log('');
}

function waitForConfirm(options = {}) {
  const stdin = process.stdin;
  const stdout = process.stdout;
  if (!stdin.isTTY) return Promise.resolve({ confirmed: false, noTty: true });
  const prompt = options.prompt || 'Update installieren?';
  stdout.write('  ' + C.bold + C.white + prompt + C.reset + '   ' + C.green + C.bold + '[J]' + C.reset + ' Ja   ' + C.red + C.bold + '[N]' + C.reset + ' Nein\n\n');
  let i = 0;
  let wave = 0;
  const width = 32;
  const draw = () => {
    const pos = wave % (width * 2);
    const head = pos < width ? pos : width * 2 - pos;
    let bar = '';
    for (let k = 0; k < width; k++) {
      const d = Math.abs(k - head);
      bar += d <= 1 ? '█' : d <= 3 ? '▓' : '░';
    }
    stdout.write('\r\x1b[2K  ' + C.cyan + SPINNER[i++ % SPINNER.length] + C.reset + ' ' + C.violet + bar + C.reset + ' ' + C.dim + 'Warte auf Bestätigung in der Konsole …' + C.reset);
    wave += 1;
  };
  draw();
  const timer = setInterval(draw, 75);
  return new Promise((resolve) => {
    const cleanup = () => {
      clearInterval(timer);
      stdin.removeListener('data', onData);
      try { stdin.setRawMode(false); } catch { /* ignore */ }
      stdin.pause();
      stdout.write('\r\x1b[2K');
    };
    const onData = (buf) => {
      const s = buf.toString('utf8');
      if (s.includes('\x03')) {
        cleanup();
        stdout.write('\n  ' + C.yellow + 'Abgebrochen.' + C.reset + '\n');
        process.exit(130);
      }
      if (s === '\x1b' || /[nNqQ]/.test(s)) {
        cleanup();
        resolve({ confirmed: false, cancelled: true });
        return;
      }
      if (/[jJyY\r\n]/.test(s)) {
        cleanup();
        resolve({ confirmed: true });
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function spinnerTask(label, fn) {
  const started = Date.now();
  let i = 0;
  const draw = () => {
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    process.stdout.write('\r\x1b[2K  ' + C.cyan + SPINNER[i++ % SPINNER.length] + C.reset + ' ' + label + ' ' + C.gray + '(' + secs + 's)' + C.reset);
  };
  draw();
  const timer = setInterval(draw, 80);
  try {
    const value = await fn();
    clearInterval(timer);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    process.stdout.write('\r\x1b[2K  ' + C.green + '✔' + C.reset + ' ' + label + ' ' + C.gray + '(' + secs + 's)' + C.reset + '\n');
    return { ok: true, value };
  } catch (err) {
    clearInterval(timer);
    process.stdout.write('\r\x1b[2K  ' + C.red + '✖' + C.reset + ' ' + label + '\n');
    return { ok: false, error: err };
  }
}

function progressBar(durationMs, label) {
  const width = 30;
  const started = Date.now();
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / Math.max(1, durationMs));
      const filled = Math.round(width * p);
      process.stdout.write('\r\x1b[2K  ' + C.violet + '█'.repeat(filled) + C.gray + '░'.repeat(width - filled) + C.reset + ' ' + label + ' ' + Math.round(p * 100) + '%');
      if (p >= 1) {
        clearInterval(timer);
        process.stdout.write('\n');
        resolve();
      }
    }, 40);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function successBox(title, lines = []) {
  console.log('');
  console.log('  ' + C.green + C.bold + '✔ ' + title + C.reset);
  for (const line of lines) console.log('  ' + C.gray + line + C.reset);
  console.log('');
}

function errorBox(title, lines = []) {
  console.log('');
  console.log('  ' + C.red + C.bold + '✖ ' + title + C.reset);
  for (const line of lines) console.log('  ' + C.red + line + C.reset);
  console.log('');
}

function cancelledBox(title, lines = []) {
  console.log('');
  console.log('  ' + C.yellow + C.bold + '⊘ ' + title + C.reset);
  for (const line of lines) console.log('  ' + C.gray + line + C.reset);
  console.log('');
}

module.exports = {
  C, SPINNER, stripAnsi, clear, banner, rule, printUpdateScreen, waitForConfirm,
  spinnerTask, progressBar, sleep, successBox, errorBox, cancelledBox
};
