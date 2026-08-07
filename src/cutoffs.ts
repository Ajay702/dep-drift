import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { ModelInfo } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataPath = path.resolve(__dirname, '..', 'data', 'cutoffs.json');

let cachedModels: ModelInfo[] | null = null;

function loadModels(): ModelInfo[] {
  if (cachedModels) return cachedModels;
  const raw = readFileSync(dataPath, 'utf-8');
  const data = JSON.parse(raw) as { models: ModelInfo[] };
  cachedModels = data.models;
  return cachedModels;
}

export function getCutoffDate(modelName: string): Date | null {
  const models = loadModels();
  const model = models.find(
    (m) => m.name.toLowerCase() === modelName.toLowerCase()
  );
  if (!model) return null;
  return new Date(model.cutoff);
}

export function listModels(): ModelInfo[] {
  return loadModels();
}
