#!/usr/bin/env bash
# Startet JARVIS im Vordergrund (fuer Terminals und Debugging).
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"
exec "${NODE_BIN:-node}" server.js
