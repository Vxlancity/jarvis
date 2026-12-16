# Changelog

## 0.1.0-beta.1 - 2026-12-16

### Hinzugefuegt
- Web-Panel mit Uebersicht, Chat, Datei-Ansicht (nur lesen) und Update-Bereich.
- Read-Only-Modus: JARVIS liest Systemdaten, Ordner und Dateien. Er aendert nichts.
- Eigene lokale KI-Engine auf Basis von llama.cpp statt Ollama: startet als Kindprozess, nutzt GGUF-Modelle aus `models/` und wird ueber die OpenAI-kompatible Schnittstelle angesprochen.
- `scripts/engine-install.js` laedt das llama.cpp-Binary nach `vendor/llama/` und GGUF-Modelle von Hugging Face nach `models/` (mit Fortschrittsanzeige, bereits geladene Dateien werden uebersprungen).
- Installer installiert fehlende System-Pakete (Node.js, Git, curl, tar) automatisch per `sudo`/`apt`; auf macOS per Homebrew, falls vorhanden. Node.js wird bei Bedarf ueber NodeSource als Version 20 installiert.
- KI-Chat mit Modell-Auswahl im Panel und im Installer.
- Installer mit Animationen, Menues und Modell-Auswahl.
- Empfohlene Mindestanforderungen (RAM und freier Speicher) fuer die KI-Modelle im Installer, im Panel und in der README.
- Update-Funktion im Web-Panel und Update-Screen in der Konsole mit Animation und Bestaetigung.
- Ein-Befehl-Installation und Start ueber jarvis.sh.

### Geaendert
- Konfiguration: `enginePort` (Standard 11435) statt `ollamaUrl`; Panel und API nutzen `engineOnline`, `engineError` und `engineLoading`.
- Chat-Agent nutzt das OpenAI-Tool-Format (`tool_call_id`, `tool_calls`) fuer die eigene Engine.
- `models/` und `vendor/` sind aus Git ausgeschlossen (`.gitignore`).
- Lizenz von MIT auf die eigene JARVIS-Lizenz 1.0 umgestellt: Mitarbeit nur fuer den Urheber und ausgewaehlte Personen, Pull Requests erlaubt, keine eigene Aenderung und keine Vermarktung.
