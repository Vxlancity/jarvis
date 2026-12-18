# JARVIS

JARVIS is a local AI assistant for Linux and macOS. It is tested on Raspberry Pi OS and Debian. **Beta 0.1 is read-only:** JARVIS reads system data, folders and files, and answers questions through its own local engine based on llama.cpp. It does not change files and does not run commands.

The repository is public.

## Requirements

- Linux or macOS, 64-bit (recommended: Raspberry Pi OS)
- Node.js 18 or newer
- For updates: Git
- For the engine: a 64-bit system; model requirements are listed in the table below

## Installation

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/Vxlancity/jarvis/main/install.sh)
```

Do not run the installer with `sudo`. It asks for `sudo` itself when it needs to install packages.

The installer:

- installs missing packages (Node.js, Git, curl, tar) automatically with `sudo`/`apt` (on macOS: Homebrew, if available),
- asks for address, port and AI model,
- downloads llama.cpp to `vendor/llama/` and the GGUF model to `models/`,
- checks the installation and starts JARVIS.

## Features in Beta 0.1

- Web panel with overview, chat, file view (read-only) and updates.
- Reads system data, folders and text files (maximum 128 KB; protected files such as `.ssh` and `.env` are blocked).
- Chat through the local engine with the tools `system_info`, `list_dir` and `read_file`.
- Updates through Git with confirmation in the console (`./jarvis.sh update`).

## Commands

```bash
cd ~/jarvis
./jarvis.sh start      # start
./jarvis.sh stop       # stop
./jarvis.sh restart    # restart
./jarvis.sh status     # show status
./jarvis.sh logs       # show logs
./jarvis.sh update     # update screen
node scripts/check.js  # self-test

node scripts/engine-install.js --engine               # download llama.cpp binary
node scripts/engine-install.js --model qwen2.5:1.5b   # download model
```

## Configuration

In `data/config.json`:

| Field | Default | Meaning |
|---|---|---|
| `host` | `127.0.0.1` | web panel address (`0.0.0.0` = LAN) |
| `port` | `3001` | web panel port |
| `model` | `qwen2.5:1.5b` | active model (empty = no chat) |
| `enginePort` | `11435` | port of the local AI engine |
| `readRoots` | `[~]` | allowed folders |

After changes: `./jarvis.sh restart`.

## Models

| Model | Download | RAM | Free disk space |
|---|---:|---:|---:|
| `qwen2.5:1.5b` (recommended) | about 1 GB | at least 4 GB | at least 2 GB |
| `llama3.2:3b` | about 2 GB | at least 8 GB | at least 4 GB |
| `qwen2.5:3b` | about 2 GB | at least 8 GB | at least 4 GB |
| `mistral:7b` | about 4 GB | at least 8 GB | at least 8 GB |

The models are GGUF files (Q4_K_M). The engine needs Linux or macOS in 64-bit. Without engine and model, the panel and the file view remain available.

## Notes

- No third-party packages in the Node code (Node.js 18+ only).
- Answers are generated locally. No data is sent to cloud services.
- Logs: `logs/jarvis.log` and `logs/engine.log`.
- Updates need a Git installation. Changes are listed in `CHANGELOG.md`.

## License

Code: **JARVIS License 1.0** (see [LICENSE](LICENSE)). Only Vxlancity and persons named in writing may work on the project. Pull requests are allowed; no own changes and no marketing. llama.cpp (MIT) and the models have their own licenses.
