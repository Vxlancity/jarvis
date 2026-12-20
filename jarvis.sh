#!/usr/bin/env bash
# JARVIS Steuerung: start, stop, restart, status, logs, update
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR" || exit 1

PID_FILE="$DIR/data/jarvis.pid"
LOG_FILE="$DIR/logs/jarvis.log"
NODE_BIN="${NODE_BIN:-node}"

C1=$'\033[38;5;45m'
C2=$'\033[38;5;141m'
CG=$'\033[38;5;48m'
CW=$'\033[38;5;220m'
CR=$'\033[38;5;203m'
CD=$'\033[2m'
CB=$'\033[1m'
CN=$'\033[0m'

info() { printf '  %s▸%s %s\n' "$C1" "$CN" "$*"; }
ok() { printf '  %s✔%s %s\n' "$CG" "$CN" "$*"; }
warn() { printf '  %s!%s %s\n' "$CW" "$CN" "$*"; }
err() { printf '  %s✖%s %s\n' "$CR" "$CN" "$*" >&2; }

get_port() {
  "$NODE_BIN" -e "try{console.log(require('./lib/config').loadConfig().port)}catch(e){console.log(3001)}" 2>/dev/null || echo 3001
}

read_pid() {
  if [ -f "$PID_FILE" ]; then tr -dc '0-9' < "$PID_FILE"; fi
}

is_running() {
  local pid
  pid="$(read_pid)"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null || return 1
  if [ -r "/proc/$pid/cmdline" ]; then
    case "$(tr '\000' ' ' < "/proc/$pid/cmdline")" in
      *server.js*) ;;
      *) return 1 ;;
    esac
  fi
  return 0
}

wait_health() {
  local port="$1" i
  for i in $(seq 1 50); do
    if command -v curl >/dev/null 2>&1; then
      if curl -fsS --max-time 1 "http://127.0.0.1:$port/api/health" >/dev/null 2>&1; then
        return 0
      fi
    elif "$NODE_BIN" -e "fetch('http://127.0.0.1:$port/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.2
  done
  return 1
}

start() {
  mkdir -p "$DIR/data" "$DIR/logs"
  if is_running; then
    ok "JARVIS laeuft bereits (PID $(read_pid))."
    return 0
  fi
  if ! command -v "$NODE_BIN" >/dev/null 2>&1; then
    err "Node.js wurde nicht gefunden. Bitte Node.js 18 oder neuer installieren."
    return 1
  fi
  local port pid
  port="$(get_port)"
  setsid nohup "$NODE_BIN" "$DIR/server.js" >>"$LOG_FILE" 2>&1 < /dev/null &
  pid=$!
  echo "$pid" > "$PID_FILE"
  if wait_health "$port"; then
    ok "JARVIS gestartet (PID $(read_pid)) · http://127.0.0.1:$port"
    return 0
  fi
  if ! is_running; then
    err "JARVIS konnte nicht gestartet werden. Letzte Logzeilen:"
    tail -n 8 "$LOG_FILE" >&2 2>/dev/null || true
    rm -f "$PID_FILE"
  else
    warn "JARVIS laeuft (PID $(read_pid)), antwortet aber noch nicht auf Port $port."
    printf '    Log: %s\n' "$LOG_FILE"
  fi
  return 1
}

stop() {
  local pid i
  if ! is_running; then
    rm -f "$PID_FILE"
    info "JARVIS laeuft nicht."
    return 0
  fi
  pid="$(read_pid)"
  kill "$pid" 2>/dev/null || true
  for i in $(seq 1 30); do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.2
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
  ok "JARVIS gestoppt (PID $pid)."
}

restart() {
  stop
  sleep 0.3
  start
}

status() {
  local port
  port="$(get_port)"
  if is_running; then
    ok "JARVIS laeuft (PID $(read_pid)) · http://127.0.0.1:$port"
  else
    info "JARVIS laeuft nicht. Start mit: ./jarvis.sh start"
  fi
}

logs() {
  if [ ! -f "$LOG_FILE" ]; then
    info "Noch keine Logdatei vorhanden."
    return 0
  fi
  tail -n 120 -f "$LOG_FILE"
}

update_cmd() {
  if [ ! -f "$DIR/update.js" ]; then
    err "update.js fehlt."
    return 1
  fi
  "$NODE_BIN" "$DIR/update.js" "$@"
}

usage() {
  printf '\n  %s%sJARVIS%s %s- Steuerung%s\n\n' "$C1" "$CB" "$CN" "$CD" "$CN"
  printf '  %s./jarvis.sh start%s      startet JARVIS im Hintergrund\n' "$CB" "$CN"
  printf '  %s./jarvis.sh stop%s       stoppt JARVIS\n' "$CB" "$CN"
  printf '  %s./jarvis.sh restart%s    startet JARVIS neu\n' "$CB" "$CN"
  printf '  %s./jarvis.sh status%s     zeigt den Status\n' "$CB" "$CN"
  printf '  %s./jarvis.sh logs%s       zeigt die Live-Logs\n' "$CB" "$CN"
  printf '  %s./jarvis.sh desktop%s    installiert die Desktop-Verknuepfung und oeffnet das App-Fenster\n' "$CB" "$CN"
  printf '  %s./jarvis.sh update%s     Update-Screen in der Konsole (Bestaetigung noetig)\n\n' "$CB" "$CN"
  printf '  Web-Panel: %shttp://127.0.0.1:%s%s\n\n' "$C1" "$(get_port)" "$CN"
  printf '  %sTipp: Update ohne Rueckfrage: ./jarvis.sh update --yes%s\n\n' "$CD" "$CN"
}

case "${1:-help}" in
  start) start ;;
  stop) stop ;;
  restart) restart ;;
  status) status ;;
  logs) logs ;;
  desktop) "$NODE_BIN" "$DIR/scripts/desktop-install.js" ;;
  update) shift; update_cmd "$@" ;;
  help|-h|--help) usage ;;
  *) err "Unbekannter Befehl: $1"; usage; exit 1 ;;
esac
