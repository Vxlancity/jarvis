'use strict';

// Empfohlene lokale Modelle fuer JARVIS.
// minRamGb: empfohlener Mindest-Arbeitsspeicher in GB.
// minDiskGb: empfohlener freier Speicherplatz in GB.
// downloadGb: ungefaehre Download-Groesse in GB.
const MODELS = [
  {
    name: 'qwen2.5:1.5b',
    recommended: true,
    downloadGb: 1,
    minRamGb: 4,
    minDiskGb: 2
  },
  {
    name: 'llama3.2:3b',
    recommended: false,
    downloadGb: 2,
    minRamGb: 8,
    minDiskGb: 4
  },
  {
    name: 'qwen2.5:3b',
    recommended: false,
    downloadGb: 2,
    minRamGb: 8,
    minDiskGb: 4
  },
  {
    name: 'mistral:7b',
    recommended: false,
    downloadGb: 4,
    minRamGb: 8,
    minDiskGb: 8
  }
];

function findModel(name) {
  return MODELS.find((m) => m.name === name) || null;
}

module.exports = { MODELS, findModel };
