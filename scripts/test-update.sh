#!/usr/bin/env bash
# Testet den Update-Ablauf mit einem lokalen Bare-Repo (ohne Netzwerk).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

BARE="$TMP/origin.git"
WORK="$TMP/install"
NEXT="$TMP/next"

mkdir -p "$TMP/data"
git init --bare --quiet "$BARE"
git -C "$BARE" symbolic-ref HEAD refs/heads/main
git clone --quiet "$ROOT" "$WORK"
cd "$WORK"
git remote set-url origin "$BARE"
git push --quiet origin HEAD:refs/heads/main

# Simuliere ein neues Update auf origin/main
git clone --quiet --branch main "$BARE" "$NEXT"
cd "$NEXT"
git config user.email "ci@example.test"
git config user.name "CI"
printf '\n<!-- ci update test -->\n' >> README.md
git add README.md
git commit --quiet -m "test: update from CI"
git push --quiet origin HEAD:refs/heads/main

# Update in der Installation ausfuehren (nicht interaktiv bestaetigt)
cd "$WORK"
export JARVIS_DATA_DIR="$TMP/data"
node update.js --yes --no-restart

node -e "const fs=require('node:fs');const s=JSON.parse(fs.readFileSync(process.env.JARVIS_DATA_DIR + '/update-state.json','utf8'));if(s.status!=='done'){console.error('Update-Status:',s);process.exit(1);}console.log('Update-Status:',s.status);"
grep -q "ci update test" README.md
echo "Update-Test OK"
