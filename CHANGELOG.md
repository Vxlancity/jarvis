# Changelog

## 0.1.0-beta.1 – 2026-12-16

### Hinzugefügt

- Web-Panel mit Übersicht, Chat, Dateiansicht (nur lesen) und Update-Bereich.
- Read-Only-Modus: JARVIS liest Systemdaten, Ordner und Dateien und nimmt keine Änderungen vor.
- Eigene lokale KI-Engine auf Basis von llama.cpp als Kindprozess; GGUF-Modelle aus `models/`; OpenAI-kompatible Schnittstelle.
- `scripts/engine-install.js` lädt das llama.cpp-Binary nach `vendor/llama/` und GGUF-Modelle von Hugging Face nach `models/` (mit Fortschrittsanzeige; vorhandene Dateien werden übersprungen).
- Installer installiert fehlende Systempakete (Node.js, Git, curl, tar) automatisch per `sudo`/`apt`; auf macOS über Homebrew, sofern vorhanden. Node.js wird bei Bedarf über NodeSource als Version 20 installiert.
- KI-Chat mit Modellauswahl im Panel und im Installer.
- Empfohlene Mindestanforderungen (RAM und freier Speicher) für die KI-Modelle im Installer, Panel und README.
- Update-Funktion im Web-Panel und Update-Bildschirm in der Konsole mit Bestätigung.
- Ein-Befehl-Installation und Start über `jarvis.sh`.

### Geändert

- Konfiguration: `enginePort` (Standard 11435) statt `ollamaUrl`; Panel und API nutzen `engineOnline`, `engineError` und `engineLoading`.
- Chat-Agent nutzt das OpenAI-Tool-Format (`tool_call_id`, `tool_calls`) für die eigene Engine.
- `models/` und `vendor/` sind von Git ausgeschlossen (`.gitignore`).
- Lizenz von MIT auf die JARVIS-Lizenz 1.0 umgestellt: Mitarbeit nur für den Urheber und ausgewählte Personen, Pull Requests erlaubt, keine eigenen Änderungen und keine Vermarktung.
