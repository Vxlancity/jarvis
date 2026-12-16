'use strict';

// Empfohlene lokale Modelle fuer JARVIS.
// minRamGb: empfohlener Mindest-Arbeitsspeicher in GB.
// minDiskGb: empfohlener freier Speicherplatz in GB.
// downloadGb: ungefaehre Download-Groesse in GB.
// file: Dateiname der GGUF-Datei in models/.
// url: Download-Quelle (Hugging Face).
const MODELS = [
  {
    name: 'qwen2.5:1.5b',
    recommended: true,
    downloadGb: 1,
    minRamGb: 4,
    minDiskGb: 2,
    file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf'
  },
  {
    name: 'llama3.2:3b',
    recommended: false,
    downloadGb: 2,
    minRamGb: 8,
    minDiskGb: 4,
    file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf'
  },
  {
    name: 'qwen2.5:3b',
    recommended: false,
    downloadGb: 2,
    minRamGb: 8,
    minDiskGb: 4,
    file: 'qwen2.5-3b-instruct-q4_k_m.gguf',
    url: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf'
  },
  {
    name: 'mistral:7b',
    recommended: false,
    downloadGb: 4,
    minRamGb: 8,
    minDiskGb: 8,
    file: 'Mistral-7B-Instruct-v0.3-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Mistral-7B-Instruct-v0.3-GGUF/resolve/main/Mistral-7B-Instruct-v0.3-Q4_K_M.gguf'
  }
];

function findModel(name) {
  return MODELS.find((m) => m.name === name) || null;
}

module.exports = { MODELS, findModel };
