# JARVIS

JARVIS is a local AI assistant for Linux and macOS. It is tested on Raspberry Pi OS and Debian. **Beta 0.2 adds voice, confirmed actions, a desktop app window and model downloads.** JARVIS reads system data, folders and files and answers questions through its own local engine based on llama.cpp. It can also write text files and run shell commands on this computer, but only after you confirm each action in the panel.

The repository is public.

## Requirements

- Linux or macOS, 64-bit (recommended: Raspberry Pi OS)
- Node.js 18 or newer
- On Linux: `libgomp1` (the installer adds it with `apt` when it is missing)
- For updates: Git
- For the engine: a 64-bit system; model requirements are listed in the table below
- For voice output (optional): a Chromium-based browser with speech synthesis, or `espeak-ng` on the server (`sudo apt install espeak-ng`)
- For the desktop app window: a Chromium-based browser (Chromium, Chrome, Edge, Brave or Vivaldi). Without one, JARVIS opens in the default browser.

## Installation

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Vxlancity/jarvis/main/install.sh)
```

Do not run the installer with `sudo`. It asks for `sudo` itself when it needs to install packages.

The installer:

- installs missing packages (Node.js, Git, curl, tar and `libgomp1` when missing) automatically with `sudo`/`apt` (on macOS: Homebrew, if available),
- asks for address, port and AI model,
- downloads llama.cpp to `vendor/llama/` and the GGUF model to `models/`,
- checks that the engine binary starts and installs `libgomp1` if a shared library is missing,
- checks the installation and starts JARVIS,
- installs the desktop launcher and menu entry on Linux.

## Features in Beta 0.2

- Web panel with overview, chat, file view and updates.
- Reads system data, folders and text files (maximum 128 KB; protected files such as `.ssh` and `.env` are blocked).
- Chat through the local engine with the tools `system_info`, `list_dir`, `read_file`, `write_file` and `run_command`.
- Confirmed actions: `write_file` (create or overwrite text files, max. 64 KB) and `run_command` (shell commands with a time limit) run only after the user clicks **Ausführen** in the chat. **Ablehnen** skips them. Actions are logged to `logs/actions.log`.
- Action safety: allowed folders come from `readRoots`; protected files and folders stay blocked; a heuristic blocklist rejects clearly dangerous commands (for example `rm -rf /`, `mkfs`, `shutdown`) before confirmation; command output is capped; commands have a time limit (default 30 s, max. 120 s). The confirmation prompt is the main safety gate.
- Voice: the chat can read answers aloud (browser speech synthesis or server-side `espeak-ng`) and accept spoken input through the browser microphone. Both are optional and off by default.
- Desktop app window: `./jarvis.sh desktop` installs a launcher and desktop entries and opens JARVIS as an app window in an installed Chromium-based browser. No extra packages are needed.
- Model manager: switch between installed models at any time; download other models from the panel and activate them automatically. A switch restarts the local engine.
- Updates through Git with confirmation in the console (`./jarvis.sh update`).
- Engine diagnostics: if a shared library is missing (for example `libgomp.so.1`), the panel and the log name it and show the install hint.

## Commands

```bash
cd ~/jarvis
./jarvis.sh start      # start
./jarvis.sh stop       # stop
./jarvis.sh restart    # restart
./jarvis.sh status     # show status
./jarvis.sh logs       # show logs
./jarvis.sh desktop    # install desktop entries and open the app window
./jarvis.sh update     # update screen
node scripts/check.js  # self-test

node scripts/engine-install.js --engine               # download llama.cpp binary
node scripts/engine-install.js --model qwen2.5:1.5b   # download model
node scripts/desktop-install.js --install             # install desktop entries only
node scripts/desktop-install.js --launch              # open the app window only
```

## Desktop app

`./jarvis.sh desktop` (or `node scripts/desktop-install.js`) writes:

- `~/.local/bin/jarvis-desktop` — launcher: starts JARVIS if needed and opens the app window
- `~/.local/share/applications/jarvis.desktop` — menu entry
- `~/Desktop/jarvis.desktop` — shortcut, if a Desktop folder exists

On Linux the app window uses an installed Chromium-based browser with `--app=<url>`. Without such a browser, JARVIS opens in the default browser. On macOS, `./jarvis.sh desktop` opens the app window directly with Chrome, Chromium, Edge or Brave from `/Applications`; the menu and desktop entries are Linux-only.

## Voice

- Toggle **Stimme** in the chat toolbar to read answers aloud. The browser uses a German voice when available; otherwise the server uses `espeak-ng` or `espeak` (`sudo apt install espeak-ng`).
- The microphone button uses browser speech recognition (Chrome or Edge; recognition may need network access). The button is disabled when the browser does not support it.

## Configuration

In `data/config.json`:

| Field | Default | Meaning |
|---|---|---|
| `host` | `127.0.0.1` | web panel address (`0.0.0.0` = LAN) |
| `port` | `3001` | web panel port |
| `model` | `qwen2.5:1.5b` | active model (empty = no chat) |
| `enginePort` | `11435` | port of the local AI engine |
| `readRoots` | `[~]` | allowed folders for reading and confirmed actions |

After changes: `./jarvis.sh restart`.

## Models

| Model | Download | RAM | Free disk space |
|---|---:|---:|---:|
| `qwen2.5:1.5b` (recommended) | about 1 GB | at least 4 GB | at least 2 GB |
| `llama3.2:3b` | about 2 GB | at least 8 GB | at least 4 GB |
| `qwen2.5:3b` | about 2 GB | at least 8 GB | at least 4 GB |
| `mistral:7b` | about 4 GB | at least 8 GB | at least 8 GB |

The models are GGUF files (Q4_K_M). Install a model in the panel with **Laden & aktivieren** or with `node scripts/engine-install.js --model <name>`. Switch the active model at any time in the panel; the engine restarts. The engine needs Linux or macOS in 64-bit. Without engine and model, the panel, the voice controls and the file view remain available.

## Security notes

- JARVIS has no login. Keep `host` on `127.0.0.1` unless you trust everyone in your network, because confirmed actions can change files and run commands as your user.
- The API checks the `Host` and `Origin` headers and rejects cross-site requests (`Sec-Fetch-Site: cross-site`), which blocks DNS-rebinding and cross-site form attacks. The panel runs an action only after you click **Ausführen** on the confirmation card.
- Dangerous commands are rejected by a heuristic blocklist before confirmation. The confirmation prompt is the main safety gate.
- Keep `readRoots` narrow if JARVIS should not reach all files in your home folder.

## Notes

- No third-party packages in the Node code (Node.js 18+ only).
- Answers are generated locally. No data is sent to cloud services. Speech output and speech recognition run in the browser or through local tools.
- Logs: `logs/jarvis.log`, `logs/engine.log` and `logs/actions.log`.
- Updates need a Git installation. Changes are listed in `CHANGELOG.md`.

## License

Code: **JARVIS License 1.0** (see [LICENSE](LICENSE)). Only Vxlancity and persons named in writing may work on the project. Pull requests are allowed; no own changes and no marketing. llama.cpp (MIT) and the models have their own licenses.
