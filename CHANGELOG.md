# Changelog

## 0.2.0-beta.1 - 2026-12-20

### Added

- Confirmed actions: new agent tools `write_file` (text files up to 64 KB) and `run_command` (shell commands with a time limit). JARVIS asks for confirmation in the chat (`POST /api/actions/approve` and `POST /api/actions/reject`) before anything is written or executed. Rejected and failed actions are logged to `logs/actions.log`.
- Action safety: paths are limited to `readRoots`; protected files and folders (`.ssh`, `.env`, keys) stay blocked; dangerous commands (for example `rm -rf /`, `mkfs`, `shutdown`) are rejected before confirmation; command output is capped; commands have a time limit (default 30 s, max. 120 s).
- Voice: browser speech output and microphone input in the chat, plus optional server-side speech output through `espeak-ng` or `espeak` (`GET /api/voice`, `POST /api/voice/speak`).
- Desktop app window: `./jarvis.sh desktop` and `scripts/desktop-install.js` install a launcher and desktop entries and open JARVIS in an app window of an installed Chromium-based browser. No third-party packages.
- Model manager: the panel lists all models, can download missing models and activate them automatically (`POST /api/model` with `download: true`); installed models can be switched at any time. `/api/status` now includes `catalog` and `modelDownload`.
- Engine diagnostics: when llama-server exits because a shared library is missing (for example `libgomp.so.1`), JARVIS shows the library name and the install hint instead of only the exit code.

### Changed

- Version `0.2.0-beta.1`; API mode is now `actions` (was `read-only`). The panel no longer says read-only.
- Installer installs `libgomp1` on Debian/Ubuntu when it is missing and verifies that llama-server starts.
- `scripts/engine-install.js` checks the engine binary with `--version` before and after installation and reports missing libraries with a hint.
- Panel updates: voice toolbar, action confirmation cards, model download rows, updated overview text.
- README and CHANGELOG updated for Beta 0.2.

## 0.1.0-beta.1 - 2026-12-18

### Added

- Web panel with overview, chat, file view (read-only) and update area.
- Read-only mode: JARVIS reads system data, folders and files and makes no changes.
- Own local AI engine based on llama.cpp as a child process; GGUF models from `models/`; OpenAI-compatible interface.
- `scripts/engine-install.js` downloads the llama.cpp binary to `vendor/llama/` and GGUF models from Hugging Face to `models/` (with progress display; existing files are skipped).
- Installer installs missing system packages (Node.js, Git, curl, tar) automatically with `sudo`/`apt`; on macOS with Homebrew, if available. Node.js is installed as version 20 through NodeSource when needed.
- AI chat with model selection in the panel and in the installer.
- Recommended minimum requirements (RAM and free disk space) for the AI models in the installer, panel and README.
- Update function in the web panel and update screen in the console with confirmation.
- One-command installation and start through `jarvis.sh`.
- Public one-command installation without a GitHub token.

### Changed

- Configuration: `enginePort` (default 11435) instead of `ollamaUrl`; panel and API use `engineOnline`, `engineError` and `engineLoading`.
- Chat agent uses the OpenAI tool format (`tool_call_id`, `tool_calls`) for the own engine.
- `models/` and `vendor/` are excluded from Git (`.gitignore`).
- License changed from MIT to the JARVIS License 1.0: work only by the author and selected persons, pull requests allowed, no own changes and no marketing.
- README and CHANGELOG are in English. UI texts are neutral and factual.
