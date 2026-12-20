#!/usr/bin/env bash
# JARVIS Installer - Ein-Befehl-Installation mit Animationen, Menues und Modell-Auswahl.
set -uo pipefail

REPO_SLUG="${JARVIS_REPO:-Vxlancity/jarvis}"
BRANCH="${JARVIS_BRANCH:-main}"
JARVIS_VERSION="0.2.0-beta.1"

if [ -t 1 ]; then
  C1=$'\033[38;5;45m'
  C2=$'\033[38;5;141m'
  CG=$'\033[38;5;48m'
  CW=$'\033[38;5;220m'
  CR=$'\033[38;5;203m'
  CD=$'\033[2m'
  CB=$'\033[1m'
  CN=$'\033[0m'
  trap 'printf "\033[?25h"' EXIT
else
  C1=''; C2=''; CG=''; CW=''; CR=''; CD=''; CB=''; CN=''
fi

SPIN_FRAMES=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
LAST_OUTPUT=""
SELECTED=""
SELECTED_INDEX=0
MODEL_MIN_RAM=0
MODEL_MIN_DISK=0
SUDO=""
APT_UPDATED=0

ok() { printf '  %s✔%s %s\n' "$CG" "$CN" "$*"; }
warn() { printf '  %s!%s %s\n' "$CW" "$CN" "$*"; }
err() { printf '  %s✖%s %s\n' "$CR" "$CN" "$*" >&2; }
info() { printf '  %s▸%s %s\n' "$C1" "$CN" "$*"; }
rule() { printf '  %s──────────────────────────────────────────────────────────%s\n' "$CD" "$CN"; }

banner() {
  printf '\n'
  printf '   %s%s  ███  ███  ████ █   █ ███  ████ %s\n' "$C1" "$CB" "$CN"
  printf '   %s%s    █ █   █ █   █ █   █  █  █    %s\n' "$C1" "$CB" "$CN"
  printf '   %s%s    █ █████ ████  █   █  █   ███ %s\n' "$C1" "$CB" "$CN"
  printf '   %s%s█   █ █   █ █  █   █ █   █      █%s\n' "$C2" "$CB" "$CN"
  printf '   %s%s ███  █   █ █   █   █   ███ ████ %s\n' "$C2" "$CB" "$CN"
  printf '\n'
  printf '   %sJARVIS · lokaler KI-Assistent · Beta %s · Actions%s\n' "$CD" "$JARVIS_VERSION" "$CN"
  printf '   %sInstaller: automatische Einrichtung, Web-Panel, Update-Screen%s\n\n' "$CD" "$CN"
}

type_line() {
  local text="$1" word
  if [ ! -t 1 ]; then printf '  %s\n' "$text"; return 0; fi
  printf '  '
  for word in $text; do
    printf '%s ' "$word"
    sleep 0.035
  done
  printf '\n'
}

spin_run() {
  local label="$1"; shift
  if [ ! -t 1 ]; then
    printf '  ▸ %s\n' "$label"
    "$@"
    local rc0=$?
    if [ "$rc0" -eq 0 ]; then ok "$label"; else err "$label"; fi
    return "$rc0"
  fi
  local tmp pid rc i=0 start now frame
  tmp="$(mktemp)"
  "$@" >"$tmp" 2>&1 &
  pid=$!
  start="$(date +%s)"
  while kill -0 "$pid" 2>/dev/null; do
    now="$(date +%s)"
    frame="${SPIN_FRAMES[$((i % 10))]}"
    printf '\r\033[2K  %s%s%s %s %s(%ss)%s' "$C1" "$frame" "$CN" "$label" "$CD" "$((now - start))" "$CN"
    i=$((i + 1))
    sleep 0.08
  done
  wait "$pid"
  rc=$?
  printf '\r\033[2K'
  if [ "$rc" -eq 0 ]; then
    printf '  %s✔%s %s %s(%ss)%s\n' "$CG" "$CN" "$label" "$CD" "$(( $(date +%s) - start ))" "$CN"
  else
    printf '  %s✖%s %s\n' "$CR" "$CN" "$label"
    if [ -s "$tmp" ]; then
      tail -n 12 "$tmp" | sed 's/^/      /' >&2
    fi
  fi
  LAST_OUTPUT="$(cat "$tmp" 2>/dev/null || true)"
  rm -f "$tmp"
  return "$rc"
}

menu_select() {
  local title="$1"; shift
  local -a labels=() descs=()
  while [ "$#" -gt 0 ]; do
    labels+=("$1")
    if [ "$#" -ge 2 ]; then descs+=("$2"); shift 2; else descs+=(""); shift 1; fi
  done
  local count=${#labels[@]} idx=0 key="" k2="" k3="" i drawn=0
  SELECTED="${labels[0]}"
  SELECTED_INDEX=0
  if [ ! -t 0 ] || [ ! -t 1 ] || [ "$count" -eq 0 ]; then return 0; fi
  printf '\033[?25l'
  while true; do
    if [ "$drawn" -eq 1 ]; then printf '\033[%dA' $((count + 1)); fi
    printf '  %s%s%s%s\033[K\n' "$C1" "$CB" "$title" "$CN"
    for ((i = 0; i < count; i++)); do
      if [ "$i" -eq "$idx" ]; then
        printf '  %s❯%s %s%s%s%-30s%s  %s%s%s\033[K\n' "$C2" "$CN" "$CB" "$C1" "$CN" "${labels[$i]}" "$CN" "$CD" "${descs[$i]}" "$CN"
      else
        printf '    %-32s  %s%s%s\033[K\n' "${labels[$i]}" "$CD" "${descs[$i]}" "$CN"
      fi
    done
    drawn=1
    IFS= read -rsn1 key || true
    if [[ "$key" == $'\x1b' ]]; then
      IFS= read -rsn1 -t 0.05 k2 || true
      IFS= read -rsn1 -t 0.05 k3 || true
      if [[ "$k2" == '[' ]]; then
        case "$k3" in
          A) idx=$(( (idx - 1 + count) % count )) ;;
          B) idx=$(( (idx + 1) % count )) ;;
        esac
      fi
    elif [[ "$key" == "" ]]; then
      break
    elif [[ "$key" =~ ^[1-9]$ ]]; then
      local n=$(( key - 1 ))
      if [ "$n" -lt "$count" ]; then idx=$n; fi
    elif [[ "$key" == "k" ]]; then
      idx=$(( (idx - 1 + count) % count ))
    elif [[ "$key" == "j" ]]; then
      idx=$(( (idx + 1) % count ))
    fi
  done
  printf '\033[?25h\n'
  SELECTED="${labels[$idx]}"
  SELECTED_INDEX=$idx
}

confirm() {
  local prompt="$1" def="${2:-j}" answer
  if [ ! -t 0 ]; then [ "$def" = "j" ]; return $?; fi
  while true; do
    if [ "$def" = "j" ]; then
      printf '  %s%s%s %s[J/n]%s ' "$CB" "$prompt" "$CN" "$CD" "$CN"
    else
      printf '  %s%s%s %s[j/N]%s ' "$CB" "$prompt" "$CN" "$CD" "$CN"
    fi
    IFS= read -r answer || true
    answer="${answer:-$def}"
    case "$answer" in
      j|J|y|Y|ja|Ja) return 0 ;;
      n|N|nein|Nein) return 1 ;;
    esac
  done
}

ask_text() {
  local prompt="$1" def="$2" answer
  if [ ! -t 0 ]; then printf '%s' "$def"; return 0; fi
  printf '  %s%s%s %s[%s]%s ' "$CB" "$prompt" "$CN" "$CD" "$def" "$CN" >&2
  IFS= read -r answer || true
  answer="${answer:-$def}"
  case "$answer" in
    "~") answer="$HOME" ;;
    "~/"*) answer="$HOME/${answer#\~/}" ;;
  esac
  printf '%s' "$answer"
}

show_progress() {
  local label="$1" percent="$2" width=30 filled i bar=''
  filled=$(( percent * width / 100 ))
  for ((i = 0; i < width; i++)); do
    if [ "$i" -lt "$filled" ]; then bar+='█'; else bar+='░'; fi
  done
  printf '  %s%s%s  %s%3s%%%s  %s%s%s\n' "$C2" "$bar" "$CN" "$CB" "$percent" "$CN" "$CD" "$label" "$CN"
}

fetch_code() {
  local dir="$1"
  if [ -d "$dir/.git" ]; then
    spin_run "Aktualisiere vorhandene Installation (git pull)" env GIT_TERMINAL_PROMPT=0 git -C "$dir" pull --ff-only origin "$BRANCH"
    return $?
  fi
  if [ -d "$dir" ] && [ -n "$(ls -A "$dir" 2>/dev/null || true)" ]; then
    err "Der Ordner $dir ist nicht leer und enthaelt keine JARVIS-Installation."
    return 1
  fi
  mkdir -p "$(dirname "$dir")" 2>/dev/null || true
  spin_run "Lade JARVIS von GitHub ($REPO_SLUG)" git clone --quiet --branch "$BRANCH" "https://github.com/${REPO_SLUG}.git" "$dir"
  if [ $? -eq 0 ]; then
    return 0
  fi
  rm -rf "$dir" 2>/dev/null || true
  return 1
}

have_cmd() {
  command -v "$1" >/dev/null 2>&1
}

have_libgomp() {
  if command -v ldconfig >/dev/null 2>&1 && ldconfig -p 2>/dev/null | grep -q 'libgomp\.so\.1'; then
    return 0
  fi
  if command -v dpkg >/dev/null 2>&1 && dpkg -s libgomp1 >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

as_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  elif [ -n "$SUDO" ]; then
    "$SUDO" "$@"
  else
    err "Administratorrechte fehlen (sudo). Bitte als root oder mit sudo ausfuehren."
    return 1
  fi
}

prepare_sudo() {
  if [ "$(id -u)" -eq 0 ]; then return 0; fi
  if ! have_cmd sudo; then
    err "sudo wurde nicht gefunden. Pakete koennen nicht automatisch installiert werden."
    return 1
  fi
  SUDO="sudo"
  if ! "$SUDO" -v; then
    err "sudo-Passwort konnte nicht bestaetigt werden."
    return 1
  fi
  return 0
}

apt_install() {
  local -a pkgs=("$@")
  if [ "${#pkgs[@]}" -eq 0 ]; then return 0; fi
  if [ "$APT_UPDATED" -eq 0 ]; then
    as_root env DEBIAN_FRONTEND=noninteractive apt-get update -qq || return 1
    APT_UPDATED=1
  fi
  as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${pkgs[@]}"
}

install_node_apt() {
  as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates curl gnupg || return 1
  curl -fsSL https://deb.nodesource.com/setup_20.x | as_root env DEBIAN_FRONTEND=noninteractive bash - >/dev/null || return 1
  as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs
}

total_ram_gb() {
  local kb="" bytes=""
  if [ -r /proc/meminfo ]; then
    kb="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo 2>/dev/null || true)"
    if [ -n "$kb" ]; then
      awk -v kb="$kb" 'BEGIN { printf "%d", int((kb + 1048575) / 1048576) }'
      return 0
    fi
  fi
  if command -v sysctl >/dev/null 2>&1; then
    bytes="$(sysctl -n hw.memsize 2>/dev/null || true)"
    if [ -n "$bytes" ]; then
      awk -v bytes="$bytes" 'BEGIN { printf "%d", int((bytes + 1073741823) / 1073741824) }'
      return 0
    fi
  fi
  printf '0'
}

free_disk_gb() {
  local dir="${1:-$HOME}" parent=""
  while [ -n "$dir" ] && [ ! -d "$dir" ]; do
    parent="$(dirname "$dir" 2>/dev/null || true)"
    if [ -z "$parent" ] || [ "$parent" = "$dir" ]; then break; fi
    dir="$parent"
  done
  if [ -z "$dir" ] || [ ! -d "$dir" ]; then dir="$HOME"; fi
  df -Pk "$dir" 2>/dev/null | awk 'NR==2 { printf "%d", int($4 / 1048576) }'
}

check_model_requirements() {
  if [ -z "${MODEL:-}" ]; then return 0; fi
  local ram_gb disk_gb base low=0
  ram_gb="$(total_ram_gb)"
  base="${INSTALL_DIR:-$HOME}"
  disk_gb="$(free_disk_gb "$base")"
  ram_gb="${ram_gb:-0}"
  disk_gb="${disk_gb:-0}"
  info "Empfohlene Mindestanforderungen fuer $MODEL: ${MODEL_MIN_RAM} GB RAM und ${MODEL_MIN_DISK} GB freier Speicher"
  if [ "$ram_gb" -lt "$MODEL_MIN_RAM" ]; then
    low=1
    if [ "$ram_gb" -eq 0 ]; then
      warn "Arbeitsspeicher konnte nicht ermittelt werden. Empfohlen sind mindestens ${MODEL_MIN_RAM} GB RAM."
    else
      warn "Nur ${ram_gb} GB RAM erkannt. Empfohlen fuer $MODEL sind mindestens ${MODEL_MIN_RAM} GB RAM."
    fi
  fi
  if [ "$disk_gb" -lt "$MODEL_MIN_DISK" ]; then
    low=1
    if [ "$disk_gb" -eq 0 ]; then
      warn "Freier Speicher konnte nicht ermittelt werden. Empfohlen sind mindestens ${MODEL_MIN_DISK} GB."
    else
      warn "Nur ${disk_gb} GB freier Speicher erkannt. Empfohlen fuer $MODEL sind mindestens ${MODEL_MIN_DISK} GB."
    fi
  fi
  if [ "$low" -eq 1 ]; then
    warn "Mit zu wenig RAM oder Speicher laeuft das Modell langsam oder das Laden schlaegt fehl."
    if ! confirm "Trotzdem mit $MODEL fortfahren?" j; then
      err "Bitte den Installer erneut starten und ein kleineres Modell waehlen."
      exit 1
    fi
  else
    ok "Geraet erfuellt die Mindestanforderungen (${ram_gb} GB RAM, ${disk_gb} GB frei)."
  fi
}

setup_engine() {
  if [ -z "$MODEL" ]; then
    info "Kein KI-Modell gewaehlt - Engine und Modell werden uebersprungen."
    return 0
  fi
  check_model_requirements
  local engine_bin="$INSTALL_DIR/vendor/llama/llama-server"
  local -a engine_check=(env)
  if [ "$(uname -s 2>/dev/null || true)" = "Darwin" ]; then
    engine_check+=("DYLD_LIBRARY_PATH=$INSTALL_DIR/vendor/llama${DYLD_LIBRARY_PATH:+:$DYLD_LIBRARY_PATH}")
  else
    engine_check+=("LD_LIBRARY_PATH=$INSTALL_DIR/vendor/llama${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}")
  fi
  engine_check+=("$engine_bin" --version)
  local engine_ok=0
  if [ -x "$engine_bin" ] && spin_run "Pruefe KI-Engine (llama-server)" "${engine_check[@]}"; then
    ok "Eigene KI-Engine ist bereit."
    engine_ok=1
  elif spin_run "Lade eigene KI-Engine (llama.cpp)" node scripts/engine-install.js --engine; then
    ok "Eigene KI-Engine ist bereit."
    if spin_run "Pruefe KI-Engine (llama-server)" "${engine_check[@]}"; then
      ok "KI-Engine startet."
      engine_ok=1
    fi
  else
    warn "KI-Engine konnte nicht geladen werden. Fehlt vielleicht libgomp1?"
  fi
  if [ "$engine_ok" -eq 0 ]; then
    if [ "$(uname -s 2>/dev/null || true)" = "Linux" ] && have_cmd apt-get; then
      warn "Installiere libgomp1 und versuche die KI-Engine erneut ..."
      if prepare_sudo && spin_run "Installiere libgomp1" apt_install libgomp1; then
        if [ ! -x "$engine_bin" ] && spin_run "Lade eigene KI-Engine (llama.cpp)" node scripts/engine-install.js --engine; then
          ok "Eigene KI-Engine ist bereit."
        fi
        if [ -x "$engine_bin" ] && spin_run "Pruefe KI-Engine (llama-server)" "${engine_check[@]}"; then
          ok "KI-Engine startet."
          engine_ok=1
        else
          warn "KI-Engine startet weiterhin nicht. Details: cd $INSTALL_DIR && node scripts/check.js"
        fi
      else
        warn "libgomp1 konnte nicht installiert werden."
      fi
    else
      warn "Bitte libgomp installieren (Debian/Ubuntu: sudo apt install libgomp1)."
    fi
  fi
  if spin_run "Lade KI-Modell $MODEL (kann einige Minuten dauern)" node scripts/engine-install.js --model "$MODEL"; then
    ok "Modell $MODEL ist bereit."
  else
    warn "Modell $MODEL konnte nicht geladen werden. Spaeter im Terminal: node scripts/engine-install.js --model $MODEL"
  fi
}

main() {
  banner
  printf '  %sWillkommen beim JARVIS Installer.%s\n' "$CD" "$CN"
  type_line "In wenigen Schritten wird JARVIS Beta 0.2 mit Sprache und bestätigten Aktionen installiert und gestartet."
  type_line "Adresse, Port und KI-Modell werden abgefragt. Fehlende Pakete, Engine und Modell werden automatisch installiert."
  printf '\n'
  rule
  info "Schritt 1/6 · Voraussetzungen pruefen und installieren"
  local os_name major pkg node_ok=0
  os_name="$(uname -s 2>/dev/null || echo unbekannt)"
  if [ "$os_name" = "Linux" ] && have_cmd apt-get; then
    local -a missing=()
    for pkg in git curl tar; do
      if ! have_cmd "$pkg"; then missing+=("$pkg"); fi
    done
    if ! have_libgomp; then missing+=("libgomp1"); fi
    node_ok=0
    if have_cmd node; then
      major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
      if [ "${major:-0}" -ge 18 ]; then node_ok=1; fi
    fi
    if [ "${#missing[@]}" -gt 0 ] || [ "$node_ok" -eq 0 ]; then
      info "Fuer die automatische Installation fehlender Pakete wird sudo benoetigt (Passwortabfrage moeglich)."
      prepare_sudo || exit 1
    fi
    if [ "${#missing[@]}" -gt 0 ]; then
      if spin_run "Installiere fehlende Pakete (${missing[*]}) per apt" apt_install "${missing[@]}"; then
        ok "Fehlende Pakete installiert: ${missing[*]}"
      else
        err "Pakete konnten nicht automatisch installiert werden (${missing[*]}). Bitte Internetverbindung und sudo pruefen."
        exit 1
      fi
    fi
    if [ "$node_ok" -eq 0 ]; then
      if have_cmd node; then
        info "Node.js $(node -v) ist zu alt. Installiere Node.js 20 ..."
      else
        info "Node.js fehlt. Installiere Node.js 20 ..."
      fi
      if spin_run "Installiere Node.js 20 (NodeSource, apt)" install_node_apt; then
        ok "Node.js 20 installiert."
      else
        warn "NodeSource-Installation fehlgeschlagen. Versuche System-Paket nodejs ..."
        spin_run "Installiere Node.js (System-Paket)" apt_install nodejs || true
      fi
    fi
    if ! have_cmd node; then
      err "Node.js konnte nicht automatisch installiert werden. Bitte manuell installieren: https://nodejs.org"
      exit 1
    fi
    major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "${major:-0}" -lt 18 ]; then
      err "Node.js $(node -v) ist zu alt (mindestens 18 noetig). Bitte manuell aktualisieren: https://nodejs.org"
      exit 1
    fi
    ok "Node.js $(node -v)"
    for pkg in git curl tar; do
      if ! have_cmd "$pkg"; then
        err "$pkg konnte nicht automatisch installiert werden. Bitte manuell installieren."
        exit 1
      fi
    done
    ok "Git $(git --version | awk '{print $3}')"
  elif [ "$os_name" = "Darwin" ]; then
    local -a need_brew=()
    node_ok=0
    if have_cmd node; then
      major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
      if [ "${major:-0}" -ge 18 ]; then node_ok=1; fi
    fi
    if ! have_cmd git; then need_brew+=(git); fi
    if ! have_cmd curl; then need_brew+=(curl); fi
    if [ "$node_ok" -eq 0 ]; then need_brew+=(node); fi
    if [ "${#need_brew[@]}" -gt 0 ]; then
      if have_cmd brew; then
        if spin_run "Installiere fehlende Pakete (${need_brew[*]}) per Homebrew" brew install "${need_brew[@]}"; then
          ok "Fehlende Pakete installiert: ${need_brew[*]}"
        else
          warn "Homebrew-Installation fehlgeschlagen."
        fi
      else
        err "Fehlende Pakete: ${need_brew[*]}. Bitte Node.js 18+ und Git installieren (z. B. ueber https://brew.sh) und den Installer erneut starten."
        exit 1
      fi
    fi
    if ! have_cmd node; then
      err "Node.js konnte nicht automatisch installiert werden. Bitte manuell installieren: https://nodejs.org"
      exit 1
    fi
    major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "${major:-0}" -lt 18 ]; then
      err "Node.js $(node -v) ist zu alt (mindestens 18 noetig). Bitte manuell aktualisieren: https://nodejs.org"
      exit 1
    fi
    if ! have_cmd git; then
      err "Git konnte nicht automatisch installiert werden."
      exit 1
    fi
    if ! have_cmd tar; then
      err "tar fehlt und konnte nicht automatisch installiert werden."
      exit 1
    fi
    ok "Node.js $(node -v)"
    ok "Git $(git --version | awk '{print $3}')"
  else
    for pkg in node git curl tar; do
      if ! have_cmd "$pkg"; then
        err "$pkg fehlt. Die automatische Installation wird auf diesem System nicht unterstuetzt (apt-get fehlt). Bitte Node.js 18+, Git, curl und tar installieren."
        exit 1
      fi
    done
    major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    if [ "${major:-0}" -lt 18 ]; then
      err "Node.js $(node -v) ist zu alt (mindestens 18 noetig). Bitte manuell aktualisieren."
      exit 1
    fi
    ok "Node.js $(node -v)"
    ok "Git $(git --version | awk '{print $3}')"
  fi
  printf '\n'
  rule
  info "Schritt 2/6 · Installationsordner"
  INSTALL_DIR=""
  local script_dir=""
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || true)"
  if [ -n "$script_dir" ] && [ -f "$script_dir/server.js" ] && [ -f "$script_dir/update.js" ] && [ -d "$script_dir/.git" ]; then
    INSTALL_DIR="$script_dir"
    ok "Nutze vorhandenes Repo: $INSTALL_DIR"
  else
    INSTALL_DIR="$(ask_text "Installationsordner" "$HOME/jarvis")"
    INSTALL_DIR="${INSTALL_DIR%/}"
    if [ -z "$INSTALL_DIR" ]; then INSTALL_DIR="$HOME/jarvis"; fi
    ok "Installationsordner: $INSTALL_DIR"
  fi
  printf '\n'
  rule
  info "Schritt 3/6 · Einstellungen"
  menu_select "Wo soll das Web-Panel erreichbar sein?" \
    "Nur lokal (empfohlen)" "127.0.0.1 - nur auf diesem Geraet" \
    "Im Netzwerk" "0.0.0.0 - im ganzen LAN erreichbar"
  if [ "$SELECTED_INDEX" -eq 1 ]; then HOST="0.0.0.0"; else HOST="127.0.0.1"; fi
  printf '\n'
  local port_input=""
  port_input="$(ask_text "Port fuer das Web-Panel" "3001")"
  while ! [[ "${port_input:-}" =~ ^[0-9]{1,5}$ ]] || [ "$port_input" -lt 1 ] || [ "$port_input" -gt 65535 ]; do
    warn "Bitte eine Zahl zwischen 1 und 65535 eingeben."
    port_input="$(ask_text "Port fuer das Web-Panel" "3001")"
  done
  PORT="$port_input"
  printf '\n'
  # Werte muessen zu lib/models.js passen.
  menu_select "Welches KI-Modell soll JARVIS nutzen?" \
    "qwen2.5:1.5b (empfohlen)" "Klein, schnell · 1 GB · mind. 4 GB RAM" \
    "llama3.2:3b" "Bessere Antworten · 2 GB · mind. 8 GB RAM" \
    "qwen2.5:3b" "Gute Qualitaet · 2 GB · mind. 8 GB RAM" \
    "mistral:7b" "Stark · 4 GB · mind. 8 GB RAM" \
    "Kein Modell" "JARVIS ohne KI-Chat starten (Panel und Lesen gehen trotzdem)"
  case "$SELECTED_INDEX" in
    0) MODEL="qwen2.5:1.5b"; MODEL_MIN_RAM=4; MODEL_MIN_DISK=2 ;;
    1) MODEL="llama3.2:3b"; MODEL_MIN_RAM=8; MODEL_MIN_DISK=4 ;;
    2) MODEL="qwen2.5:3b"; MODEL_MIN_RAM=8; MODEL_MIN_DISK=4 ;;
    3) MODEL="mistral:7b"; MODEL_MIN_RAM=8; MODEL_MIN_DISK=8 ;;
    *) MODEL=""; MODEL_MIN_RAM=0; MODEL_MIN_DISK=0 ;;
  esac
  printf '\n'
  ok "Adresse: $HOST · Port: $PORT · Modell: ${MODEL:-keins}"
  printf '\n'
  rule
  info "Schritt 4/6 · Code laden"
  if ! fetch_code "$INSTALL_DIR"; then
    err "JARVIS konnte nicht geladen werden. Bitte Internetverbindung pruefen."
    exit 1
  fi
  cd "$INSTALL_DIR" || { err "Ordner $INSTALL_DIR nicht gefunden."; exit 1; }
  chmod +x install.sh jarvis.sh start.sh scripts/check.js scripts/engine-install.js update.js server.js 2>/dev/null || true
  ok "Code ist bereit: $INSTALL_DIR"
  show_progress "Code geladen" 35
  if spin_run "Schreibe Konfiguration" node -e "const c=require('./lib/config');const cfg=c.loadConfig();cfg.host=process.argv[1];cfg.port=Number(process.argv[2]);cfg.model=process.argv[3];c.saveConfig(cfg);" "$HOST" "$PORT" "$MODEL"; then
    ok "Konfiguration gespeichert (data/config.json)"
  else
    err "Konfiguration konnte nicht gespeichert werden."
    exit 1
  fi
  printf '\n'
  rule
  info "Schritt 5/6 · KI-Engine und Modell einrichten"
  setup_engine
  show_progress "KI-Engine und Modell geprueft" 65
  if spin_run "Pruefe Installation (Selbsttest)" node scripts/check.js --quiet; then
    ok "Selbsttest bestanden"
  else
    err "Selbsttest fehlgeschlagen. Details: cd $INSTALL_DIR && node scripts/check.js"
    exit 1
  fi
  show_progress "Installation geprueft" 85
  printf '\n'
  rule
  info "Schritt 6/6 · JARVIS starten"
  bash jarvis.sh stop >/dev/null 2>&1 || true
  if spin_run "Starte JARVIS" bash jarvis.sh start; then
    ok "JARVIS laeuft."
  else
    err "JARVIS konnte nicht gestartet werden. Log: $INSTALL_DIR/logs/jarvis.log"
    exit 1
  fi
  if [ "$(uname -s 2>/dev/null || true)" = "Linux" ]; then
    if spin_run "Installiere Desktop-Verknuepfung" node scripts/desktop-install.js --install; then
      ok "Desktop-App ist im Menue verfuegbar (Befehl: ./jarvis.sh desktop)."
    else
      warn "Desktop-Verknuepfung konnte nicht installiert werden. Spaeter: ./jarvis.sh desktop"
    fi
  fi
  show_progress "Fertig" 100
  printf '\n'
  rule
  printf '  %s%s✔ JARVIS Beta %s ist installiert und laeuft%s\n' "$CG" "$CB" "$JARVIS_VERSION" "$CN"
  rule
  if [ "$HOST" = "0.0.0.0" ]; then
    local ips ip1
    ips="$(hostname -I 2>/dev/null | xargs || true)"
    ip1="${ips%% *}"
    if [ -n "$ip1" ]; then printf '  %sWeb-Panel:%s  http://%s:%s\n' "$CB" "$CN" "$ip1" "$PORT"; fi
    printf '  %sLokal:%s      http://127.0.0.1:%s\n' "$CB" "$CN" "$PORT"
  else
    printf '  %sWeb-Panel:%s  http://127.0.0.1:%s\n' "$CB" "$CN" "$PORT"
  fi
  printf '  %sOrdner:%s     %s\n' "$CB" "$CN" "$INSTALL_DIR"
  printf '  %sModell:%s     %s\n' "$CB" "$CN" "${MODEL:-keins}"
  printf '\n'
  printf '  %sNuetzliche Befehle:%s\n' "$CB" "$CN"
  printf '    cd %s\n' "$INSTALL_DIR"
  printf '    ./jarvis.sh status      Status anzeigen\n'
  printf '    ./jarvis.sh logs        Logs ansehen\n'
  printf '    ./jarvis.sh desktop     JARVIS als Desktop-App-Fenster oeffnen\n'
  printf '    ./jarvis.sh update      Update-Screen in der Konsole (Bestaetigung mit J)\n'
  printf '    ./jarvis.sh stop        JARVIS stoppen\n'
  printf '\n'
  printf '  %sHinweis:%s Updates werden im Web-Panel angefordert und in der Konsole bestaetigt.\n' "$CD" "$CN"
  printf '  %sBeta 0.2: JARVIS liest und antwortet. Dateien schreiben und Befehle ausfuehren nur nach Bestaetigung im Panel.%s\n\n' "$CD" "$CN"
}
main "$@"
