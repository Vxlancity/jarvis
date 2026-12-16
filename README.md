# JARVIS

JARVIS ist ein lokaler KI-Assistent für Linux und macOS (getestet auf Raspberry Pi OS und Debian). **Beta 0.1 arbeitet ausschließlich lesend:** JARVIS liest Systemdaten, Ordner und Dateien und beantwortet Fragen über eine eigene lokale Engine auf Basis von llama.cpp. Es werden keine Dateien geändert und keine Befehle ausgeführt.

Das Repository ist privat. Für Installation und Updates ist ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis` erforderlich.

## Voraussetzungen

- Linux oder macOS, 64-Bit (empfohlen: Raspberry Pi OS)
- Node.js 18 oder neuer
- Für Updates: Git
- Für die Engine: 64-Bit-System; Modell-Mindestanforderungen siehe Tabelle

## Installation

```bash
GH_TOKEN=<token> bash -c 'bash <(curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github.raw" https://api.github.com/repos/Vxlancity/jarvis/contents/install.sh)'
```

Der Installer:

- installiert fehlende Pakete (Node.js, Git, curl, tar) automatisch per `sudo`/`apt` (macOS: Homebrew, sofern vorhanden),
- fragt Adresse, Port und KI-Modell ab,
- lädt llama.cpp nach `vendor/llama/` und das GGUF-Modell nach `models/`,
- prüft die Installation und startet JARVIS.

Das Token wird in `~/.config/jarvis/token` gespeichert (Rechte 600).

## Funktionen in Beta 0.1

- Web-Panel mit Übersicht, Chat, Dateiansicht (nur lesen) und Updates.
- Systemdaten, Ordner und Textdateien lesen (maximal 128 KB; geschützte Dateien wie `.ssh` und `.env` sind gesperrt).
- Chat über die lokale Engine mit den Werkzeugen `system_info`, `list_dir` und `read_file`.
- Updates über Git mit Bestätigung in der Konsole (`./jarvis.sh update`).

## Befehle

```bash
cd ~/jarvis
./jarvis.sh start      # starten
./jarvis.sh stop       # stoppen
./jarvis.sh restart    # neu starten
./jarvis.sh status     # Status anzeigen
./jarvis.sh logs       # Logs anzeigen
./jarvis.sh update     # Update-Bildschirm
node scripts/check.js  # Selbsttest

node scripts/engine-install.js --engine               # llama.cpp-Binary laden
node scripts/engine-install.js --model qwen2.5:1.5b   # Modell laden
```

## Konfiguration

In `data/config.json`:

| Feld | Standard | Bedeutung |
|---|---|---|
| `host` | `127.0.0.1` | Adresse des Web-Panels (`0.0.0.0` = LAN) |
| `port` | `3001` | Port des Web-Panels |
| `model` | `qwen2.5:1.5b` | aktives Modell (leer = kein Chat) |
| `enginePort` | `11435` | Port der lokalen KI-Engine |
| `readRoots` | `[~]` | erlaubte Ordner |

Nach Änderungen: `./jarvis.sh restart`.

## Modelle

| Modell | Download | RAM | Freier Speicher |
|---|---:|---:|---:|
| `qwen2.5:1.5b` (empfohlen) | ca. 1 GB | mind. 4 GB | mind. 2 GB |
| `llama3.2:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB |
| `qwen2.5:3b` | ca. 2 GB | mind. 8 GB | mind. 4 GB |
| `mistral:7b` | ca. 4 GB | mind. 8 GB | mind. 8 GB |

Die Modelle sind GGUF-Dateien (Q4_K_M). Die Engine benötigt Linux oder macOS in 64-Bit. Ohne Engine und Modell bleiben Panel und Dateiansicht verfügbar.

## Hinweise

- Keine Fremdpakete im Node-Code (nur Node.js 18+).
- Antworten werden lokal erzeugt. Es werden keine Daten an Cloud-Dienste gesendet.
- Logs: `logs/jarvis.log` und `logs/engine.log`.
- Updates benötigen eine Git-Installation. Änderungen stehen in `CHANGELOG.md`.

## Lizenz

Code: **JARVIS-Lizenz 1.0** (siehe [LICENSE](LICENSE)). Nur Vxlancity und schriftlich benannte Personen dürfen am Projekt arbeiten. Pull Requests sind erlaubt; keine eigenen Änderungen und keine Vermarktung. llama.cpp (MIT) und die Modelle haben eigene Lizenzen.
