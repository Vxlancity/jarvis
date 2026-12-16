'use strict';

const os = require('node:os');
const fs = require('node:fs');

function readProcStat() {
  try {
    const parts = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/);
    if (parts[0] !== 'cpu') return null;
    const nums = parts.slice(1).map(Number);
    const idle = (nums[3] || 0) + (nums[4] || 0);
    const total = nums.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
    return { idle, total };
  } catch {
    return null;
  }
}

async function cpuUsage() {
  const a = readProcStat();
  if (!a) return null;
  await new Promise((resolve) => setTimeout(resolve, 150));
  const b = readProcStat();
  if (!b) return null;
  const dTotal = b.total - a.total;
  if (dTotal <= 0) return 0;
  const dIdle = b.idle - a.idle;
  return Math.max(0, Math.min(100, Math.round((1 - dIdle / dTotal) * 1000) / 10));
}

function diskInfo(target) {
  try {
    const st = fs.statfsSync(target);
    const total = st.blocks * st.bsize;
    const free = st.bavail * st.bsize;
    const used = Math.max(0, total - free);
    return { path: target, total, free, used, percent: total ? Math.round((used / total) * 1000) / 10 : 0 };
  } catch {
    return null;
  }
}

function distroName() {
  try {
    const raw = fs.readFileSync('/etc/os-release', 'utf8');
    const m = raw.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
    if (m) return m[1];
  } catch { /* not linux */ }
  return os.type();
}

function availableMemory() {
  try {
    const raw = fs.readFileSync('/proc/meminfo', 'utf8');
    const m = raw.match(/^MemAvailable:\s+(\d+)\s+kB/m);
    if (m) return Number(m[1]) * 1024;
  } catch { /* not linux */ }
  return os.freemem();
}

function addresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const [name, list] of Object.entries(nets)) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push({ iface: name, address: ni.address });
    }
  }
  return out;
}

async function getSystemInfo() {
  const usage = await cpuUsage();
  const totalMem = os.totalmem();
  const freeMem = availableMemory();
  const usedMem = Math.max(0, totalMem - freeMem);
  const cpus = os.cpus() || [];
  return {
    time: new Date().toISOString(),
    hostname: os.hostname(),
    os: os.type() + ' ' + os.release(),
    distro: distroName(),
    arch: os.arch(),
    platform: process.platform,
    node: process.version,
    uptimeSec: Math.round(os.uptime()),
    jarvisUptimeSec: Math.round(process.uptime()),
    cpu: {
      model: cpus[0] ? String(cpus[0].model).trim() : 'unbekannt',
      cores: cpus.length,
      usagePercent: usage,
      load: os.loadavg().map((n) => Math.round(n * 100) / 100)
    },
    memory: { total: totalMem, free: freeMem, used: usedMem, percent: totalMem ? Math.round((usedMem / totalMem) * 1000) / 10 : 0 },
    disk: diskInfo(os.homedir()),
    addresses: addresses()
  };
}

module.exports = { getSystemInfo, diskInfo, addresses };
