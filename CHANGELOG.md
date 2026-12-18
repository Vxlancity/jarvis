# Changelog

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
