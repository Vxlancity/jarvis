<div align="center">

# 🤖 JARVIS

**Dein lokaler Assistent auf dem Raspberry Pi. Beta 0.1 liest Systemdaten, Ordner und Dateien, beantwortet Fragen mit einem lokalen Modell über die eigene Engine auf Basis von llama.cpp und ändert nichts.**

Made by [Vxlancity](https://github.com/Vxlancity).

[![Version](https://img.shields.io/badge/version-0.1.0--beta.1-2ea44f?logo=github)](CHANGELOG.md)
[![Runtime](https://img.shields.io/badge/runtime-Node.js%2018%2B-1f6feb?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Model](https://img.shields.io/badge/model-llama.cpp%20%2F%20lokal-8957e5)](https://github.com/ggml-org/llama.cpp)
[![Mode](https://img.shields.io/badge/mode-read--only-2ea44f)](#-read-only-und-sicherheit)
[![Status](https://img.shields.io/badge/status-beta-orange)](#-grenzen)

[Was Beta 0.1 kann](#-was-beta-01-kann) · [Installation](#-installation) · [Web-Panel](#-web-panel) · [Updates](#-updates) · [Befehle](#-befehle) · [Konfiguration](#-konfiguration) · [Read-only](#-read-only-und-sicherheit) · [Grenzen](#-grenzen) · [Hilfe](#-hilfe)

</div>

> [!IMPORTANT]
> **Beta 0.1 ist Read-Only.** JARVIS liest Systemdaten, Ordner und Dateien und beantwortet Fragen mit einem lokalen Modell. Er ändert nichts, führt keine Befehle aus und steuert keine Geräte. Schreib-, Lösch- und Befehls-Endpunkte gibt es nicht.

> [!NOTE]
> Das Repo ist **privat**. Für die Installation brauchst du ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis`. Der Installer speichert es nur in `~/.config/jarvis/token` (Rechte 600), nicht im Git-Remote.

Keine Fremdpakete im Node-Code: JARVIS braucht nur Node.js (ab Version 18) und Git. Für den Chat kommt die eigene lokale KI-Engine auf Basis von llama.cpp dazu. Der Installer lädt das llama.cpp-Binary und das GGUF-Modell automatisch.

## 🤖 Was Beta 0.1 kann

- **Web-Panel** mit vier Bereichen: Übersicht, Chat, Dateien (nur lesen), Updates.
- **Systemdaten lesen**: CPU, Arbeitsspeicher, Speicherplatz, Uptime, Hostname, IP-Adressen.
- **Dateien lesen**: Ordner anzeigen und Textdateien ansehen (maximal 128 KB). Pfade außerhalb der erlaubten Ordner und geschützte Dateien (z. B. `.ssh`, `.env`, Schlüssel) sind gesperrt.
- **KI-Chat** über die eigene lokale Engine (llama.cpp) mit Werkzeugen für Systeminfos, Ordnerliste und Dateien lesen. Das Modell ist im Installer oder im Panel wählbar (GGUF-Dateien in `models/`).
- **Installer** mit Animationen, Menüs und Modell-Auswahl. Fehlende Voraussetzungen (Node.js, Git, curl, tar) installiert er unter Debian/Raspberry Pi OS automatisch per `sudo`/`apt` (macOS: Homebrew, falls vorhanden), lädt llama.cpp und das Modell und startet JARVIS.
- **Update-Funktion im Web-Panel** und **Update-Screen in der Konsole** mit Animation. Updates müssen in der Konsole bestätigt werden.

Noch nicht enthalten: Dateien ändern, Befehle ausführen, Geräte steuern, Sprache, Automationen.

## 🚀 Installation

Das Repo ist **privat**. Du brauchst ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis` (Fine-grained Token oder `gh auth login` und `export GH_TOKEN=$(gh auth token)`).

```bash
GH_TOKEN=dein_token bash -c 'bash <(curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github.raw" https://api.github.com/repos/Vxlancity/jarvis/contents/install.sh)'
```

Der Installer installiert fehlende Voraussetzungen automatisch, fragt nach Adresse, Port und KI-Modell, lädt den Code, richtet die eigene KI-Engine samt Modell ein, prüft die Installation und startet JARVIS.

| Schritt | Aktion |
|:---:|---|
| 1 | **Prüft und installiert die Voraussetzungen.** Fehlende Pakete (Git, curl, tar) und Node.js werden unter Debian/Raspberry Pi OS automatisch per `sudo`/`apt` installiert; Node.js bei Bedarf als Version 20 über NodeSource. Auf macOS werden fehlende Pakete per Homebrew installiert, falls vorhanden. |
| 2 | **Wählt den Installationsordner.** Standard `~/jarvis` oder das vorhandene Repo. |
| 3 | **Fragt die Einstellungen ab** (Pfeiltasten oder Zahl, Enter bestätigt): Adresse (`127.0.0.1` nur lokal und empfohlen, oder `0.0.0.0` im LAN erreichbar), Port (Standard `3001`) und KI-Modell (`qwen2.5:1.5b` empfohlen für den Pi, `llama3.2:3b`, `qwen2.5:3b`, `mistral:7b` oder keins). Jede Modell-Option zeigt RAM-Bedarf und Download-Größe. |
| 4 | **Lädt den Code.** Das Token wird nicht im Git-Remote gespeichert, sondern nur in `~/.config/jarvis/token` (Rechte 600), damit spätere Updates funktionieren. |
| 5 | **Richtet KI-Engine und Modell ein.** Prüft RAM und freien Speicher gegen die empfohlenen Mindestanforderungen (fragt nach, wenn es knapp wird). Lädt das llama.cpp-Binary nach `vendor/llama/` und das gewählte GGUF-Modell nach `models/` (über `scripts/engine-install.js`, mit Fortschrittsanzeige). |
| 6 | **Prüft und startet.** Führt den Selbsttest aus, startet JARVIS und zeigt die Adresse des Web-Panels. |

<details>
<summary>Alternative: erst klonen, dann installieren</summary>

```bash
gh repo clone Vxlancity/jarvis ~/jarvis
cd ~/jarvis
bash install.sh
```

Oder mit Token:

```bash
git clone https://x-access-token:DEIN_TOKEN@github.com/Vxlancity/jarvis.git ~/jarvis
cd ~/jarvis && bash install.sh
```

</details>

## 🖥️ Web-Panel

Standardadresse: `http://127.0.0.1:3001` (oder `http://<IP-des-Geräts>:3001`, wenn im Installer LAN gewählt wurde).

| Bereich | Inhalt |
|---|---|
| **Übersicht** | CPU, RAM, Speicherplatz, Uptime, Geräteinformationen, Modellwechsel, empfohlene Modelle mit Mindestanforderungen, Liste der Fähigkeiten. |
| **Chat** | Fragen an JARVIS. Er nutzt das aktive Modell über die eigene lokale Engine (llama.cpp) und die Werkzeuge `system_info`, `list_dir` und `read_file`. Die Antwort zeigt an, welche Werkzeuge benutzt wurden. |
| **Dateien** | Ordner durchsuchen und Textdateien im Lesemodus öffnen (Brotkrumen-Navigation, Größe und Änderungsdatum). |
| **Updates** | Version und Commit, „Nach Updates suchen“, „Update anfordern“ und der Update-Bildschirm. |

## 🔄 Updates

Updates laufen über Git und werden **in der Konsole bestätigt**:

| Schritt | Aktion |
|:---:|---|
| 1 | Im Panel unter **Updates** auf **Update anfordern** klicken. Das Panel zeigt den Update-Screen mit Animation und dem Befehl `cd ~/jarvis && ./jarvis.sh update`. |
| 2 | In der Konsole (SSH oder Terminal auf dem Gerät): `cd ~/jarvis && ./jarvis.sh update`. |
| 3 | Der **Update-Screen** in der Konsole zeigt die aktuelle Version, die neuen Commits und eine laufende Animation. Mit **J** (oder Enter) wird das Update bestätigt, mit **N** abgebrochen. Das Panel zeigt währenddessen „Warte auf Bestätigung“ und danach den Fortschritt live. |
| 4 | JARVIS lädt die Änderungen, prüft die Installation mit dem Selbsttest und startet neu. Schlägt der Selbsttest fehl, wird das Update automatisch zurückgerollt (`git reset --hard <alter Stand>`). |

Ohne Rückfrage (z. B. für Automatisierung): `./jarvis.sh update --yes`. Ohne Neustart: `./jarvis.sh update --no-restart`.

## 🎛️ Befehle

```bash
cd ~/jarvis
./jarvis.sh start      # JARVIS im Hintergrund starten
./jarvis.sh stop       # stoppen
./jarvis.sh restart    # neu starten
./jarvis.sh status     # Status anzeigen
./jarvis.sh logs       # Live-Logs
./jarvis.sh update     # Update-Screen in der Konsole
node scripts/check.js  # Selbsttest (Syntax, Reader, API, Panel)
./start.sh             # im Vordergrund starten (für Terminals/Debugging)

node scripts/engine-install.js --engine              # llama.cpp-Binary laden (falls nötig)
node scripts/engine-install.js --model qwen2.5:1.5b  # GGUF-Modell laden oder wechseln
```

## ⚙️ Konfiguration

Die Konfiguration liegt in `data/config.json` und wird vom Installer geschrieben oder im Panel geändert:

| Feld | Standard | Bedeutung |
|---|---|---|
| `host` | `127.0.0.1` | Adresse des Web-Panels (`0.0.0.0` = LAN) |
| `port` | `3001` | Port des Web-Panels |
| `model` | `qwen2.5:1.5b` | aktives Modell (GGUF in `models/`, leer = kein Chat) |
| `enginePort` | `11435` | Port der lokalen KI-Engine (bindet nur an `127.0.0.1`) |
| `readRoots` | `[~]` | erlaubte Ordner für die Datei-Ansicht und den Chat |

Nach Änderungen an `data/config.json` JARVIS neu starten: `./jarvis.sh restart`.

## 🔒 Read-only und Sicherheit

- Beta 0.1 hat nur lesende Funktionen. Es gibt keine Schreib-, Lösch- oder Befehls-Endpunkte.
- Dateizugriffe sind auf `readRoots` begrenzt. Pfade mit `..` oder Symlinks nach draußen werden abgelehnt.
- Geschützte Namen sind immer gesperrt: `.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.env*`, `id_rsa*`, `*.pem`, `*.key`, Dateien mit `secret`, `password`, `token` oder `credential` im Namen.
- Gelesen werden maximal 128 KB pro Datei, Binärdateien werden abgelehnt.
- Das Web-Panel hat keine Anmeldung. Standard ist deshalb `127.0.0.1`. Wer `0.0.0.0` wählt, sollte das Panel nur im eigenen Netz betreiben.
- Antworten kommen lokal von der eigenen KI-Engine (llama.cpp). Es werden keine Daten an Cloud-Dienste gesendet. Nur der einmalige Download von Engine und Modell greift auf GitHub (llama.cpp) und Hugging Face (GGUF) zu.

## 📋 Voraussetzungen

- Linux (getestet auf Raspberry Pi OS / Debian; für die Engine 64-Bit) oder macOS
- Node.js 18 oder neuer, Git, curl, tar, bash. Der Installer installiert fehlende Pakete automatisch (Debian/Raspberry Pi OS per `sudo`/`apt`, macOS per Homebrew, falls vorhanden).
- Für den Chat: die eigene Engine (llama.cpp) und ein GGUF-Modell. Beides lädt der Installer automatisch; das Binary ist wenige zehn MB groß, das Modell siehe Tabelle.

### Empfohlene Mindestanforderungen der KI-Modelle

| Modell | Download | RAM | Freier Speicher | Hinweis |
|---|---:|---:|---:|---|
| `qwen2.5:1.5b` | ca. 1 GB | mind. 4 GB | mind. 2 GB | Empfohlen für den Pi |
| `llama3.2:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB | Bessere Antworten |
| `qwen2.5:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB | Gute Qualität |
| `mistral:7b` | ca. 4 GB | mind. 8 GB | mind. 8 GB | Stark, braucht viel RAM |

Die Modelle sind GGUF-Dateien (Q4_K_M). Das Panel zeigt diese Tabelle unter **Übersicht**. Der Installer prüft RAM und freien Speicher und fragt vor dem Laden des Modells nach, wenn das Gerät darunter liegt.

## 📁 Dateien

| Pfad | Inhalt |
|---|---|
| `server.js` | HTTP-Server, Panel und API |
| `update.js` | Update-Ablauf mit Bestätigung, Rollback und Neustart |
| `lib/config.js` | Konfiguration laden und speichern |
| `lib/models.js` | Empfohlene Modelle, Mindestanforderungen und GGUF-Download-Quellen |
| `lib/system.js` | Systemdaten lesen (CPU, RAM, Speicher, Netzwerk) |
| `lib/reader.js` | sicherer Lesezugriff auf Ordner und Dateien |
| `lib/engine.js` | Steuerung der eigenen KI-Engine (llama.cpp): starten, stoppen, Status, Chat |
| `lib/agent.js` | Chat-Agent mit Read-Only-Werkzeugen |
| `lib/updater.js` | Git-Updateprüfung und gemeinsamer Update-Status |
| `lib/update-screen.js` | animierter Update-Screen für die Konsole |
| `lib/views.js` | HTML des Web-Panels |
| `public/` | CSS, JS und Favicon des Panels |
| `install.sh` | Installer: installiert fehlende Pakete automatisch und richtet Engine und Modell ein |
| `jarvis.sh` | Steuerung: start, stop, restart, status, logs, update |
| `start.sh` | Vordergrundstart |
| `scripts/check.js` | Selbsttest |
| `scripts/engine-install.js` | lädt llama.cpp-Binary nach `vendor/llama/` und GGUF-Modell nach `models/` |
| `scripts/test-update.sh` | End-to-End-Test des Updates mit lokalem Bare-Repo |
| `.github/workflows/ci.yml` | CI: Selbsttests, Update-Test, Syntaxprüfung |
| `CHANGELOG.md` | Was sich geändert hat |

`models/` und `vendor/` werden bei der Installation angelegt und sind nicht Teil von Git (siehe `.gitignore`). Engine-Logs stehen in `logs/engine.log`.

## ⚠️ Grenzen

- **Beta 0.1.** Nur lesen. Schreiben, Befehle, Geräte, Sprache und Automationen fehlen noch.
- **Ein Gerät.** JARVIS ist für einen lokalen Rechner oder Pi gedacht, nicht für mehrere Nutzer.
- **Kein Login.** Das Panel gehört ins lokale Netz oder hinter einen eigenen Proxy.
- **Eigene Engine nötig.** Ohne installierte Engine (llama.cpp) und GGUF-Modell gibt es keinen Chat; Systemdaten und Dateien gehen trotzdem. Logs: `logs/engine.log`.
- **64-Bit für die Engine.** Die vorgebauten llama.cpp-Binaries gibt es für Linux x64/arm64 und macOS x64/arm64. Auf einem 32-Bit-System bleibt der Chat aus; alles andere funktioniert.
- **Modellqualität.** Kleine Modelle auf dem Pi sind langsam und machen Fehler. Die Mindestanforderungen sind Empfehlungen. `qwen2.5:1.5b` ist ein Kompromiss, kein Ersatz für ein großes Modell.

## 🧯 Fehlerbehebung

| Symptom | Ursache und Lösung |
|---|---|
| Port belegt | Anderen Port in `data/config.json` setzen und `./jarvis.sh restart`. |
| KI-Engine nicht erreichbar | `./jarvis.sh restart` ausführen und `logs/engine.log` ansehen. Fehlt das Binary: `node scripts/engine-install.js --engine`. Ist der Port belegt, `enginePort` in `data/config.json` ändern. |
| Modell nicht installiert | Im Terminal laden: `node scripts/engine-install.js --model qwen2.5:1.5b` (oder anderes Modell), danach `./jarvis.sh restart`. |
| Download schlägt fehl | Internetverbindung prüfen und den Installer oder `node scripts/engine-install.js --model <name>` erneut ausführen. Fertige Dateien werden übersprungen, mit `--force` neu geladen. |
| Modell zu langsam oder startet nicht | RAM und freien Speicher prüfen (siehe Voraussetzungen). Im Panel ein kleineres Modell wählen oder den Installer mit `qwen2.5:1.5b` ausführen. |
| Update-Prüfung schlägt fehl | Token prüfen (`~/.config/jarvis/token`) oder `./jarvis.sh update` direkt in einem Terminal ausführen. `git remote -v` darf kein Token enthalten. |
| Panel von außen nicht erreichbar | Installer erneut ausführen und „Im Netzwerk“ wählen oder `host` auf `0.0.0.0` setzen. |
| Sonst etwas | `./jarvis.sh logs`, `logs/jarvis.log` oder `logs/engine.log`. |

## ✅ Getestet

- GitHub Actions (Node 20): 51 Selbsttests grün, End-to-End-Update-Test mit lokalem Bare-Repo grün, Syntaxprüfung für `install.sh`, `jarvis.sh`, `start.sh`, `./jarvis.sh help`, `./jarvis.sh status` und die Update-Screen-Ausgabe.
- Echte Downloads des llama.cpp-Binaries und der GGUF-Modelle, ein kompletter Lauf auf einem frischen Pi und das Panel im Browser wurden noch nicht geprüft. Feedback hilft.

<details>
<summary>Selbsttest lokal ausführen</summary>

```bash
cd ~/jarvis
node scripts/check.js
bash scripts/test-update.sh
```

</details>

## 🧾 Credits

| Teil | Wer | Lizenz |
|---|---|---|
| JARVIS (Code, Installer, Panel) | [Vxlancity](https://github.com/Vxlancity) | JARVIS-Lizenz 1.0 (siehe [LICENSE](LICENSE)) |
| Lokale Engine / Chat | [llama.cpp](https://github.com/ggml-org/llama.cpp) (ggml-org) | MIT (eigenes Projekt) |
| Laufzeit | [Node.js](https://nodejs.org) | eigene Lizenz |
| Modelle (Qwen, Llama, Mistral, GGUF) | jeweilige Anbieter | eigene Lizenzen |

## 💬 Hilfe

Fehler und Ideen → [Issue](https://github.com/Vxlancity/jarvis/issues) in diesem Repo. Bitte keine Tokens, Passwörter oder vertraulichen Dateiinhalte posten.

## 📜 Lizenz

Der Code in diesem Repo steht unter der **JARVIS-Lizenz 1.0**, siehe [`LICENSE`](LICENSE). Kurz gesagt: Nur Vxlancity und ausgewählte Personen dürfen am Projekt arbeiten. Pull Requests sind erlaubt. Das Projekt darf nicht für eigene Zwecke geändert und nicht vermarktet werden. llama.cpp und die Modelle haben eigene Lizenzen.

<div align="center">

<sub>Beta 0.1 · Read-Only · In Arbeit. Läuft lokal auf deinem Gerät, ohne Cloud.</sub>

</div>
