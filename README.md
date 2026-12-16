# JARVIS

Lokaler KI-Assistent fuer Linux und Raspberry Pi. **Beta 0.1** ist **Read-Only**: JARVIS liest Systemdaten, Ordner und Dateien und beantwortet Fragen mit einem lokalen KI-Modell ueber [Ollama](https://ollama.com). Er aendert nichts, fuehrt keine Befehle aus und steuert keine Geraete.

Keine Fremdpakete: JARVIS braucht nur Node.js (ab Version 18) und Git. Fuer den Chat zusaetzlich Ollama.

## Was Beta 0.1 kann

- **Web-Panel** mit vier Bereichen: Uebersicht, Chat, Dateien (nur lesen), Updates.
- **Systemdaten lesen**: CPU, Arbeitsspeicher, Speicherplatz, Uptime, Hostname, IP-Adressen.
- **Dateien lesen**: Ordner anzeigen und Textdateien ansehen (maximal 128 KB). Pfade ausserhalb der erlaubten Ordner und geschuetzte Dateien (z. B. `.ssh`, `.env`, Schluessel) sind gesperrt.
- **KI-Chat** ueber Ollama mit Werkzeugen fuer Systeminfos, Ordnerliste und Dateien lesen. Das Modell ist im Installer oder im Panel waehlbar.
- **Installer** mit Animationen, Menues, Modell-Auswahl und einem Befehl fuer Installation und Start.
- **Update-Funktion im Web-Panel** und **Update-Screen in der Konsole** mit Animation. Updates muessen in der Konsole bestaetigt werden.

Noch nicht enthalten: Dateien aendern, Befehle ausfuehren, Geraete steuern, Sprache, Automationen.

## Schnellstart mit einem Befehl

Das Repo ist **privat**. Du brauchst daher ein GitHub-Token mit Lesezugriff auf `Vxlancity/jarvis` (Fine-grained Token oder `gh auth login` und `export GH_TOKEN=$(gh auth token)`).

```bash
GH_TOKEN=dein_token bash -c 'bash <(curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github.raw" https://api.github.com/repos/Vxlancity/jarvis/contents/install.sh)'
```

Der Installer fragt nach Adresse, Port und KI-Modell, laedt den Code, installiert optional Ollama und das Modell, prueft die Installation und startet JARVIS.

### Alternative: erst klonen, dann installieren

```bash
gh repo clone Vxlancity/jarvis ~/jarvis
cd ~/jarvis
bash install.sh
```

oder mit Token:

```bash
git clone https://x-access-token:DEIN_TOKEN@github.com/Vxlancity/jarvis.git ~/jarvis
cd ~/jarvis && bash install.sh
```

## Installer

Der Installer zeigt ein Banner, erklaert die Schritte mit Animationen und stellt Menues zur Auswahl bereit (Pfeiltasten oder Zahl, Enter bestaetigt):

1. **Voraussetzungen**: Node.js 18+ und Git.
2. **Installationsordner**: Standard `~/jarvis` (oder das vorhandene Repo).
3. **Einstellungen**:
   - Adresse: `127.0.0.1` (nur lokal, empfohlen) oder `0.0.0.0` (im LAN erreichbar).
   - Port: Standard `3001`.
   - **KI-Modell-Auswahl**: `qwen2.5:1.5b` (empfohlen fuer den Pi), `llama3.2:3b`, `qwen2.5:3b`, `mistral:7b` oder keins.
4. **Code laden**: klont das private Repo. Das Token wird nicht im Git-Remote gespeichert, sondern nur in `~/.config/jarvis/token` (Rechte 600), damit spaetere Updates funktionieren.
5. **KI-Modell einrichten**: installiert Ollama auf Wunsch ueber `ollama.com/install.sh` und laedt das gewaehlte Modell mit Fortschrittsanzeige.
6. **Pruefen und starten**: fuehrt den Selbsttest aus, startet JARVIS und zeigt die Adresse des Web-Panels.

## Web-Panel

Standardadresse: `http://127.0.0.1:3001` (oder `http://<IP-des-Geraets>:3001`, wenn im Installer LAN gewaehlt wurde).

- **Uebersicht**: CPU, RAM, Speicherplatz, Uptime, Geraeteinfos, Modellwechsel, Liste der Faehigkeiten.
- **Chat**: Fragen an JARVIS. Er nutzt das aktive Ollama-Modell und die Werkzeuge `system_info`, `list_dir` und `read_file`. Die Antwort zeigt an, welche Werkzeuge benutzt wurden.
- **Dateien**: Ordner durchsuchen und Textdateien im Lesemodus oeffnen (Brotkrumen-Navigation, Groesse und Aenderungsdatum).
- **Updates**: Version und Commit, "Nach Updates suchen", "Update anfordern" und der Update-Bildschirm.

## Updates

Updates laufen ueber Git und werden **in der Konsole bestaetigt**:

1. Im Panel unter **Updates** auf **Update anfordern** klicken. Das Panel zeigt den Update-Screen mit Animation und dem Befehl `cd ~/jarvis && ./jarvis.sh update`.
2. In der Konsole (SSH oder Terminal auf dem Geraet) den Befehl ausfuehren:

   ```bash
   cd ~/jarvis
   ./jarvis.sh update
   ```

3. Der **Update-Screen** in der Konsole zeigt die aktuelle Version, die neuen Commits und eine laufende Animation. Mit **J** (oder Enter) wird das Update bestaetigt, mit **N** abgebrochen. Das Panel zeigt waehrenddessen "Warte auf Bestaetigung" und danach den Fortschritt live an.
4. JARVIS laedt die Aenderungen, prueft die Installation mit dem Selbsttest und startet neu. Schlaegt der Selbsttest fehl, wird das Update automatisch zurueckgerollt.

Ohne Rueckfrage (z. B. fuer Automatisierung): `./jarvis.sh update --yes`. Ohne Neustart: `./jarvis.sh update --no-restart`.

## Befehle

```bash
cd ~/jarvis
./jarvis.sh start      # JARVIS im Hintergrund starten
./jarvis.sh stop       # stoppen
./jarvis.sh restart    # neu starten
./jarvis.sh status     # Status anzeigen
./jarvis.sh logs       # Live-Logs
./jarvis.sh update     # Update-Screen in der Konsole
node scripts/check.js  # Selbsttest (Syntax, Reader, API, Panel)
./start.sh             # im Vordergrund starten (fuer Terminals/Debugging)
```

## Konfiguration

Die Konfiguration liegt in `data/config.json` und wird vom Installer geschrieben oder im Panel geaendert:

| Feld | Standard | Bedeutung |
| --- | --- | --- |
| `host` | `127.0.0.1` | Adresse des Web-Panels (`0.0.0.0` = LAN) |
| `port` | `3001` | Port des Web-Panels |
| `model` | `qwen2.5:1.5b` | aktives Ollama-Modell (leer = kein Chat) |
| `ollamaUrl` | `http://127.0.0.1:11434` | Adresse von Ollama |
| `readRoots` | `[~]` | erlaubte Ordner fuer die Datei-Ansicht und den Chat |

Nach Aenderungen an `data/config.json` JARVIS neu starten: `./jarvis.sh restart`.

## Read-Only und Sicherheit

- Beta 0.1 hat nur lesende Funktionen. Es gibt keine Schreib-, Loesch- oder Befehls-Endpunkte.
- Dateizugriffe sind auf `readRoots` begrenzt. Pfade mit `..` oder Symlinks nach draussen werden abgelehnt.
- Geschuetzte Namen sind immer gesperrt: `.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.env*`, `id_rsa*`, `*.pem`, `*.key`, Dateien mit `secret`, `password`, `token` oder `credential` im Namen.
- Gelesen werden maximal 128 KB pro Datei, Binaerdateien werden abgelehnt.
- Das Web-Panel hat keine Anmeldung. Standard ist deshalb `127.0.0.1`. Wer `0.0.0.0` waehlt, sollte das Panel nur im eigenen Netz betreiben.
- Antworten kommen lokal von Ollama. Es werden keine Daten an Cloud-Dienste gesendet.

## Voraussetzungen

- Linux (getestet auf Raspberry Pi OS / Debian) oder macOS
- Node.js 18 oder neuer, Git, curl, bash
- Fuer den Chat: Ollama und ein Modell (der Installer hilft dabei)
- Empfehlung fuer den Pi: `qwen2.5:1.5b`

## Projektstruktur

```
server.js              HTTP-Server, Panel und API
update.js              Update-Ablauf mit Bestaetigung, Rollback und Neustart
lib/config.js          Konfiguration laden und speichern
lib/system.js          Systemdaten lesen (CPU, RAM, Speicher, Netzwerk)
lib/reader.js          sicherer Lesezugriff auf Ordner und Dateien
lib/ollama.js          Ollama-Client (Modelle, Chat)
lib/agent.js           Chat-Agent mit Read-Only-Werkzeugen
lib/updater.js         Git-Updatepruefung und gemeinsamer Update-Status
lib/update-screen.js   animierter Update-Screen fuer die Konsole
lib/views.js           HTML des Web-Panels
public/                CSS, JS und Favicon des Panels
install.sh             Installer mit Animationen und Menues
jarvis.sh              Steuerung: start, stop, restart, status, logs, update
start.sh               Vordergrundstart
scripts/check.js       Selbsttest
```

## Fehlerbehebung

- **Port belegt**: anderen Port in `data/config.json` setzen und `./jarvis.sh restart`.
- **Ollama nicht erreichbar**: `ollama serve` starten oder im Panel ein Modell laden (`ollama pull qwen2.5:1.5b`).
- **Update-Pruefung schlaegt fehl**: Token pruefen (`~/.config/jarvis/token`) oder `./jarvis.sh update` direkt in einem Terminal ausfuehren. `git remote -v` darf keine Tokens enthalten.
- **Panel-Zugriff von aussen**: Installer erneut ausfuehren und "Im Netzwerk" waehlen oder `host` auf `0.0.0.0` setzen.
- **Logs**: `./jarvis.sh logs` oder `logs/jarvis.log`.

## Lizenz

MIT
