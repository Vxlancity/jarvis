<div align="center">

# 🤖 JARVIS

**Dein lokaler Assistent auf dem Raspberry Pi. Beta 0.1 liest Systemdaten, Ordner und Dateien, beantwortet Fragen mit einem lokalen Modell über Ollama und ändert nichts.**

Made by [Vxlancity](https://github.com/Vxlancity).

[![Version](https://img.shields.io/badge/version-0.1.0--beta.1-2ea44f?logo=github)](CHANGELOG.md)
[![Runtime](https://img.shields.io/badge/runtime-Node.js%2018%2B-1f6feb?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Model](https://img.shields.io/badge/model-Ollama%20%2F%20lokal-8957e5)](https://ollama.com)
[![Mode](https://img.shields.io/badge/mode-read--only-2ea44f)](#-read-only-und-sicherheit)
[![Status](https://img.shields.io/badge/status-beta-orange)](#-grenzen)

[Was Beta 0.1 kann](#-was-beta-01-kann) · [Installation](#-installation) · [Web-Panel](#-web-panel) · [Updates](#-updates) · [Befehle](#-befehle) · [Konfiguration](#-konfiguration) · [Read-only](#-read-only-und-sicherheit) · [Grenzen](#-grenzen) · [Hilfe](#-hilfe)

</div>

> [!IMPORTANT]
> **Beta 0.1 ist Read-Only.** JARVIS liest Systemdaten, Ordner und Dateien und beantwortet Fragen mit einem lokalen Modell. Er ändert nichts, führt keine Befehle aus und steuert keine Geräte. Schreib-, Lösch- und Befehls-Endpunkte gibt es nicht.

> [!NOTE]
> Das Repo ist **privat**. Für die Installation brauchst du ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis`. Der Installer speichert es nur in `~/.config/jarvis/token` (Rechte 600), nicht im Git-Remote.

Keine Fremdpakete: JARVIS braucht nur Node.js (ab Version 18) und Git. Für den Chat kommt Ollama dazu.

## 🤖 Was Beta 0.1 kann

- **Web-Panel** mit vier Bereichen: Übersicht, Chat, Dateien (nur lesen), Updates.
- **Systemdaten lesen**: CPU, Arbeitsspeicher, Speicherplatz, Uptime, Hostname, IP-Adressen.
- **Dateien lesen**: Ordner anzeigen und Textdateien ansehen (maximal 128 KB). Pfade außerhalb der erlaubten Ordner und geschützte Dateien (z. B. `.ssh`, `.env`, Schlüssel) sind gesperrt.
- **KI-Chat** über Ollama mit Werkzeugen für Systeminfos, Ordnerliste und Dateien lesen. Das Modell ist im Installer oder im Panel wählbar.
- **Installer** mit Animationen, Menüs, Modell-Auswahl und einem Befehl für Installation und Start.
- **Update-Funktion im Web-Panel** und **Update-Screen in der Konsole** mit Animation. Updates müssen in der Konsole bestätigt werden.

Noch nicht enthalten: Dateien ändern, Befehle ausführen, Geräte steuern, Sprache, Automationen.

## 🚀 Installation

Das Repo ist **privat**. Du brauchst ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis` (Fine-grained Token oder `gh auth login` und `export GH_TOKEN=$(gh auth token)`).

```bash
GH_TOKEN=dein_token bash -c 'bash <(curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github.raw" https://api.github.com/repos/Vxlancity/jarvis/contents/install.sh)'
```

Der Installer fragt nach Adresse, Port und KI-Modell, lädt den Code, installiert optional Ollama und das Modell, prüft die Installation und startet JARVIS.

| Schritt | Aktion |
|:---:|---|
| 1 | **Prüft die Voraussetzungen.** Node.js 18+ und Git. |
| 2 | **Wählt den Installationsordner.** Standard `~/jarvis` oder das vorhandene Repo. |
| 3 | **Fragt die Einstellungen ab** (Pfeiltasten oder Zahl, Enter bestätigt): Adresse (`127.0.0.1` nur lokal und empfohlen, oder `0.0.0.0` im LAN erreichbar), Port (Standard `3001`) und KI-Modell (`qwen2.5:1.5b` empfohlen für den Pi, `llama3.2:3b`, `qwen2.5:3b`, `mistral:7b` oder keins). Jede Modell-Option zeigt RAM-Bedarf und Download-Größe. |
| 4 | **Lädt den Code.** Das Token wird nicht im Git-Remote gespeichert, sondern nur in `~/.config/jarvis/token` (Rechte 600), damit spätere Updates funktionieren. |
| 5 | **Richtet das KI-Modell ein.** Prüft RAM und freien Speicher gegen die empfohlenen Mindestanforderungen (fragt nach, wenn es knapp wird), installiert Ollama auf Wunsch über `ollama.com/install.sh` und lädt das gewählte Modell mit Fortschrittsanzeige. |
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
| **Chat** | Fragen an JARVIS. Er nutzt das aktive Ollama-Modell und die Werkzeuge `system_info`, `list_dir` und `read_file`. Die Antwort zeigt an, welche Werkzeuge benutzt wurden. |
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
```

## ⚙️ Konfiguration

Die Konfiguration liegt in `data/config.json` und wird vom Installer geschrieben oder im Panel geändert:

| Feld | Standard | Bedeutung |
|---|---|---|
| `host` | `127.0.0.1` | Adresse des Web-Panels (`0.0.0.0` = LAN) |
| `port` | `3001` | Port des Web-Panels |
| `model` | `qwen2.5:1.5b` | aktives Ollama-Modell (leer = kein Chat) |
| `ollamaUrl` | `http://127.0.0.1:11434` | Adresse von Ollama |
| `readRoots` | `[~]` | erlaubte Ordner für die Datei-Ansicht und den Chat |

Nach Änderungen an `data/config.json` JARVIS neu starten: `./jarvis.sh restart`.

## 🔒 Read-only und Sicherheit

- Beta 0.1 hat nur lesende Funktionen. Es gibt keine Schreib-, Lösch- oder Befehls-Endpunkte.
- Dateizugriffe sind auf `readRoots` begrenzt. Pfade mit `..` oder Symlinks nach draußen werden abgelehnt.
- Geschützte Namen sind immer gesperrt: `.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.env*`, `id_rsa*`, `*.pem`, `*.key`, Dateien mit `secret`, `password`, `token` oder `credential` im Namen.
- Gelesen werden maximal 128 KB pro Datei, Binärdateien werden abgelehnt.
- Das Web-Panel hat keine Anmeldung. Standard ist deshalb `127.0.0.1`. Wer `0.0.0.0` wählt, sollte das Panel nur im eigenen Netz betreiben.
- Antworten kommen lokal von Ollama. Es werden keine Daten an Cloud-Dienste gesendet.

## 📋 Voraussetzungen

- Linux (getestet auf Raspberry Pi OS / Debian) oder macOS
- Node.js 18 oder neuer, Git, curl, bash
- Für den Chat: Ollama und ein Modell (der Installer hilft dabei)

### Empfohlene Mindestanforderungen der KI-Modelle

| Modell | Download | RAM | Freier Speicher | Hinweis |
|---|---:|---:|---:|---|
| `qwen2.5:1.5b` | ca. 1 GB | mind. 4 GB | mind. 2 GB | Empfohlen für den Pi |
| `llama3.2:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB | Bessere Antworten |
| `qwen2.5:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB | Gute Qualität |
| `mistral:7b` | ca. 4 GB | mind. 8 GB | mind. 8 GB | Stark, braucht viel RAM |

Das Panel zeigt diese Tabelle unter **Übersicht**. Der Installer prüft RAM und freien Speicher und fragt vor dem Laden des Modells nach, wenn das Gerät darunter liegt.

## 📁 Dateien

| Pfad | Inhalt |
|---|---|
| `server.js` | HTTP-Server, Panel und API |
| `update.js` | Update-Ablauf mit Bestätigung, Rollback und Neustart |
| `lib/config.js` | Konfiguration laden und speichern |
| `lib/models.js` | Empfohlene Modelle und ihre Mindestanforderungen |
| `lib/system.js` | Systemdaten lesen (CPU, RAM, Speicher, Netzwerk) |
| `lib/reader.js` | sicherer Lesezugriff auf Ordner und Dateien |
| `lib/ollama.js` | Ollama-Client (Modelle, Chat) |
| `lib/agent.js` | Chat-Agent mit Read-Only-Werkzeugen |
| `lib/updater.js` | Git-Updateprüfung und gemeinsamer Update-Status |
| `lib/update-screen.js` | animierter Update-Screen für die Konsole |
| `lib/views.js` | HTML des Web-Panels |
| `public/` | CSS, JS und Favicon des Panels |
| `install.sh` | Installer mit Animationen und Menüs |
| `jarvis.sh` | Steuerung: start, stop, restart, status, logs, update |
| `start.sh` | Vordergrundstart |
| `scripts/check.js` | Selbsttest |
| `scripts/test-update.sh` | End-to-End-Test des Updates mit lokalem Bare-Repo |
| `.github/workflows/ci.yml` | CI: Selbsttests, Update-Test, Syntaxprüfung |
| `CHANGELOG.md` | Was sich geändert hat |

## ⚠️ Grenzen

- **Beta 0.1.** Nur lesen. Schreiben, Befehle, Geräte, Sprache und Automationen fehlen noch.
- **Ein Gerät.** JARVIS ist für einen lokalen Rechner oder Pi gedacht, nicht für mehrere Nutzer.
- **Kein Login.** Das Panel gehört ins lokale Netz oder hinter einen eigenen Proxy.
- **Ollama nötig.** Ohne laufendes Ollama und Modell gibt es keinen Chat; Systemdaten und Dateien gehen trotzdem.
- **Modellqualität.** Kleine Modelle auf dem Pi sind langsam und machen Fehler. Die Mindestanforderungen sind Empfehlungen. `qwen2.5:1.5b` ist ein Kompromiss, kein Ersatz für ein großes Modell.

## 🧯 Fehlerbehebung

| Symptom | Ursache und Lösung |
|---|---|
| Port belegt | Anderen Port in `data/config.json` setzen und `./jarvis.sh restart`. |
| Ollama nicht erreichbar | `ollama serve` starten oder im Panel ein Modell laden (`ollama pull qwen2.5:1.5b`). |
| Modell zu langsam oder startet nicht | RAM und freien Speicher prüfen (siehe Voraussetzungen). Im Panel ein kleineres Modell wählen oder den Installer mit `qwen2.5:1.5b` ausführen. |
| Update-Prüfung schlägt fehl | Token prüfen (`~/.config/jarvis/token`) oder `./jarvis.sh update` direkt in einem Terminal ausführen. `git remote -v` darf kein Token enthalten. |
| Panel von außen nicht erreichbar | Installer erneut ausführen und „Im Netzwerk“ wählen oder `host` auf `0.0.0.0` setzen. |
| Sonst etwas | `./jarvis.sh logs` oder `logs/jarvis.log`. |

## ✅ Getestet

- GitHub Actions (Node 20): 47 Selbsttests grün, End-to-End-Update-Test mit lokalem Bare-Repo grün, Syntaxprüfung für `install.sh`, `jarvis.sh`, `start.sh`, `./jarvis.sh help`, `./jarvis.sh status` und die Update-Screen-Ausgabe.
- Ein kompletter Lauf auf einem frischen Pi und das Panel im Browser wurden noch nicht geprüft. Feedback hilft.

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
| Lokale Modelle / Chat | [Ollama](https://ollama.com) | MIT (eigenes Projekt) |
| Laufzeit | [Node.js](https://nodejs.org) | eigene Lizenz |
| Modelle (Qwen, Llama, Mistral) | jeweilige Anbieter | eigene Lizenzen |

## 💬 Hilfe

Fehler und Ideen → [Issue](https://github.com/Vxlancity/jarvis/issues) in diesem Repo. Bitte keine Tokens, Passwörter oder vertraulichen Dateiinhalte posten.

## 📜 Lizenz

Der Code in diesem Repo steht unter der **JARVIS-Lizenz 1.0**, siehe [`LICENSE`](LICENSE). Kurz gesagt: Nur Vxlancity und ausgewählte Personen dürfen am Projekt arbeiten. Pull Requests sind erlaubt. Das Projekt darf nicht für eigene Zwecke geändert und nicht vermarktet werden. Ollama und die Modelle haben eigene Lizenzen.

<div align="center">

<sub>Beta 0.1 · Read-Only · In Arbeit. Läuft lokal auf deinem Gerät, ohne Cloud.</sub>

</div>
